package webpush

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"strings"
	"syscall"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/hkdf"

	"trainee-backend/internal/models"
)

type StoreDeps interface {
	GetSystemSetting(ctx context.Context, key string) ([]byte, error)
	UpdateSystemSetting(ctx context.Context, key string, value []byte) error
	ListPushSubscriptionsByUser(ctx context.Context, usuariID string) ([]models.PushSubscription, error)
	DeletePushSubscriptionByEndpoint(ctx context.Context, endpoint string) error
}

type PushPayload struct {
	Title string `json:"title"`
	Body  string `json:"body"`
	URL   string `json:"url"`
	Tag   string `json:"tag,omitempty"`
}

type Service struct {
	store      StoreDeps
	publicB64  string
	privateB64 string
	ecdsaKey   *ecdsa.PrivateKey
	subject    string
	httpClient *http.Client
}

type storedVAPIDKeys struct {
	PublicKey  string `json:"public_key"`
	PrivateKey string `json:"private_key"`
}

func GenerateVAPIDKeys() (publicB64, privateB64 string, err error) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return "", "", err
	}
	pubBytes := make([]byte, 65)
	pubBytes[0] = 0x04
	priv.PublicKey.X.FillBytes(pubBytes[1:33])
	priv.PublicKey.Y.FillBytes(pubBytes[33:65])

	privBytes := make([]byte, 32)
	priv.D.FillBytes(privBytes)

	return base64.RawURLEncoding.EncodeToString(pubBytes),
		base64.RawURLEncoding.EncodeToString(privBytes),
		nil
}

func decodeVAPIDPrivateKey(pubB64, privB64 string) (*ecdsa.PrivateKey, error) {
	pubBytes, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(pubB64))
	if err != nil || len(pubBytes) != 65 || pubBytes[0] != 0x04 {
		return nil, fmt.Errorf("clau pública VAPID no vàlida")
	}
	privBytes, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(privB64))
	if err != nil || len(privBytes) == 0 || len(privBytes) > 32 {
		return nil, fmt.Errorf("clau privada VAPID no vàlida")
	}

	d := new(big.Int).SetBytes(privBytes)
	x := new(big.Int).SetBytes(pubBytes[1:33])
	y := new(big.Int).SetBytes(pubBytes[33:65])

	return &ecdsa.PrivateKey{
		PublicKey: ecdsa.PublicKey{
			Curve: elliptic.P256(),
			X:     x,
			Y:     y,
		},
		D: d,
	}, nil
}

func isBlockedIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() || ip.IsMulticast()
}

// ValidateEndpointURL valida que un endpoint Web Push utilitza HTTPS i no apunta a hosts/IPs internes (SSRF).
func ValidateEndpointURL(raw string) error {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return fmt.Errorf("endpoint push invàlid")
	}
	if !strings.EqualFold(parsed.Scheme, "https") {
		return fmt.Errorf("l'endpoint push ha d'utilitzar https")
	}
	host := strings.ToLower(strings.TrimSpace(parsed.Hostname()))
	if host == "" {
		return fmt.Errorf("host d'endpoint push buit")
	}
	if host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".internal") {
		return fmt.Errorf("host d'endpoint push no permès")
	}
	if ip := net.ParseIP(host); ip != nil && isBlockedIP(ip) {
		return fmt.Errorf("adreça IP d'endpoint push no permesa")
	}
	return nil
}

func newSafePushHTTPClient() *http.Client {
	dialer := &net.Dialer{
		Timeout: 5 * time.Second,
		Control: func(network, address string, c syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil {
				return err
			}
			if ip := net.ParseIP(host); ip != nil && isBlockedIP(ip) {
				return fmt.Errorf("connexió push bloquejada a IP interna")
			}
			return nil
		},
	}
	return &http.Client{
		Timeout: 10 * time.Second,
		Transport: &http.Transport{
			DialContext: dialer.DialContext,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func NewService(ctx context.Context, s StoreDeps, envPub, envPriv, subject string) (*Service, error) {
	pub := strings.TrimSpace(envPub)
	priv := strings.TrimSpace(envPriv)

	if pub == "" || priv == "" {
		raw, err := s.GetSystemSetting(ctx, "vapid_keys")
		if err == nil && len(raw) > 0 {
			var stored storedVAPIDKeys
			if json.Unmarshal(raw, &stored) == nil && stored.PublicKey != "" && stored.PrivateKey != "" {
				pub = stored.PublicKey
				priv = stored.PrivateKey
			}
		}
	}

	if pub == "" || priv == "" {
		var err error
		pub, priv, err = GenerateVAPIDKeys()
		if err != nil {
			return nil, fmt.Errorf("error generant claus VAPID: %w", err)
		}
		if raw, err := json.Marshal(storedVAPIDKeys{PublicKey: pub, PrivateKey: priv}); err == nil {
			_ = s.UpdateSystemSetting(ctx, "vapid_keys", raw)
		}
		log.Println("🔑 [WEBPUSH] Generades i desades noves claus VAPID a system_settings")
	}

	ecdsaKey, err := decodeVAPIDPrivateKey(pub, priv)
	if err != nil {
		return nil, err
	}

	sub := strings.TrimSpace(subject)
	if sub == "" {
		sub = "mailto:hola@trainee.cat"
	}

	return &Service{
		store:      s,
		publicB64:  pub,
		privateB64: priv,
		ecdsaKey:   ecdsaKey,
		subject:    sub,
		httpClient: newSafePushHTTPClient(),
	}, nil
}

func (s *Service) PublicKey() string {
	if s == nil {
		return ""
	}
	return s.publicB64
}

func (s *Service) buildVAPIDAuthHeader(endpoint string) (string, error) {
	u, err := url.Parse(endpoint)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return "", fmt.Errorf("endpoint push no vàlid")
	}
	aud := fmt.Sprintf("%s://%s", u.Scheme, u.Host)
	claims := jwt.MapClaims{
		"aud": aud,
		"exp": time.Now().Add(12 * time.Hour).Unix(),
		"sub": s.subject,
	}
	tok := jwt.NewWithClaims(jwt.SigningMethodES256, claims)
	signed, err := tok.SignedString(s.ecdsaKey)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("vapid t=%s, k=%s", signed, s.publicB64), nil
}

// encryptPayload implements RFC 8291 (aes128gcm) content encoding.
func encryptPayload(uaPubB64, authSecretB64 string, plaintext []byte) ([]byte, error) {
	uaPubBytes, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(strings.TrimSpace(uaPubB64), "="))
	if err != nil {
		return nil, fmt.Errorf("p256dh base64url error: %w", err)
	}
	authSecret, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(strings.TrimSpace(authSecretB64), "="))
	if err != nil || len(authSecret) != 16 {
		return nil, fmt.Errorf("auth_secret no vàlid")
	}

	asPriv, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return nil, err
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return nil, err
	}

	return encryptPayloadWithParams(uaPubBytes, authSecret, asPriv, salt, plaintext)
}

func encryptPayloadWithParams(uaPubBytes, authSecret []byte, asPriv *ecdh.PrivateKey, salt, plaintext []byte) ([]byte, error) {
	uaPub, err := ecdh.P256().NewPublicKey(uaPubBytes)
	if err != nil {
		return nil, fmt.Errorf("clau pública subscriptor no vàlida: %w", err)
	}

	ecdhSecret, err := asPriv.ECDH(uaPub)
	if err != nil {
		return nil, err
	}
	asPubBytes := asPriv.PublicKey().Bytes()

	// key_info = "WebPush: info\x00" || ua_public || as_public
	keyInfo := make([]byte, 0, 14+len(uaPubBytes)+len(asPubBytes))
	keyInfo = append(keyInfo, []byte("WebPush: info\x00")...)
	keyInfo = append(keyInfo, uaPubBytes...)
	keyInfo = append(keyInfo, asPubBytes...)

	ikmReader := hkdf.New(sha256.New, ecdhSecret, authSecret, keyInfo)
	ikm := make([]byte, 32)
	if _, err := io.ReadFull(ikmReader, ikm); err != nil {
		return nil, err
	}

	cekInfo := []byte("Content-Encoding: aes128gcm\x00")
	cek := make([]byte, 16)
	if _, err := io.ReadFull(hkdf.New(sha256.New, ikm, salt, cekInfo), cek); err != nil {
		return nil, err
	}

	nonceInfo := []byte("Content-Encoding: nonce\x00")
	nonce := make([]byte, 12)
	if _, err := io.ReadFull(hkdf.New(sha256.New, ikm, salt, nonceInfo), nonce); err != nil {
		return nil, err
	}

	block, err := aes.NewCipher(cek)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}

	// Record plaintext + last-record delimiter 0x02 (RFC 8188 / RFC 8291)
	padded := make([]byte, len(plaintext)+1)
	copy(padded, plaintext)
	padded[len(plaintext)] = 0x02

	ciphertext := aead.Seal(nil, nonce, padded, nil)

	// RFC 8188 header: salt(16) || rs(4, 4096) || idlen(1, 65) || asPubBytes(65)
	header := make([]byte, 16+4+1+len(asPubBytes))
	copy(header[0:16], salt)
	binary.BigEndian.PutUint32(header[16:20], 4096)
	header[20] = byte(len(asPubBytes))
	copy(header[21:], asPubBytes)

	out := make([]byte, 0, len(header)+len(ciphertext))
	out = append(out, header...)
	out = append(out, ciphertext...)
	return out, nil
}

func (s *Service) SendToSubscription(ctx context.Context, sub models.PushSubscription, payload PushPayload) (status int, gone bool, err error) {
	if err := ValidateEndpointURL(sub.Endpoint); err != nil {
		return 0, false, err
	}
	rawJSON, err := json.Marshal(payload)
	if err != nil {
		return 0, false, err
	}
	encrypted, err := encryptPayload(sub.P256dh, sub.AuthSecret, rawJSON)
	if err != nil {
		return 0, false, err
	}

	authHeader, err := s.buildVAPIDAuthHeader(sub.Endpoint)
	if err != nil {
		return 0, false, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, sub.Endpoint, bytes.NewReader(encrypted))
	if err != nil {
		return 0, false, err
	}
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("Content-Encoding", "aes128gcm")
	req.Header.Set("TTL", "86400")
	req.Header.Set("Urgency", "normal")
	req.Header.Set("Authorization", authHeader)

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return 0, false, err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return resp.StatusCode, true, fmt.Errorf("subscripció push expirada (HTTP %d)", resp.StatusCode)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 512))
		return resp.StatusCode, false, fmt.Errorf("error push endpoint HTTP %d", resp.StatusCode)
	}
	return resp.StatusCode, false, nil
}

func (s *Service) NotifyUser(usuariID string, payload PushPayload) {
	if s == nil || s.store == nil || usuariID == "" {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		subs, err := s.store.ListPushSubscriptionsByUser(ctx, usuariID)
		if err != nil || len(subs) == 0 {
			return
		}
		for _, sub := range subs {
			_, gone, errSend := s.SendToSubscription(ctx, sub, payload)
			if gone {
				_ = s.store.DeletePushSubscriptionByEndpoint(ctx, sub.Endpoint)
			} else if errSend != nil {
				log.Printf("[WEBPUSH] Error enviant push a usuari %s: %v", usuariID, errSend)
			}
		}
	}()
}

func (s *Service) SendTestToUser(ctx context.Context, usuariID string) (sent int, failed int, err error) {
	if s == nil || s.store == nil {
		return 0, 0, fmt.Errorf("servei webpush no disponible")
	}
	subs, err := s.store.ListPushSubscriptionsByUser(ctx, usuariID)
	if err != nil {
		return 0, 0, err
	}
	if len(subs) == 0 {
		return 0, 0, fmt.Errorf("no tens cap dispositiu subscrit encara")
	}

	payload := PushPayload{
		Title: "TrainEE · Notificacions actives!",
		Body:  "Les notificacions al mòbil funcionen correctament. Quan rebis un missatge o sol·licitud de cotxe t'avisarem aquí.",
		URL:   "/missatges",
		Tag:   "trainee-test",
	}

	var lastErr error
	for _, sub := range subs {
		_, gone, errSend := s.SendToSubscription(ctx, sub, payload)
		if gone {
			_ = s.store.DeletePushSubscriptionByEndpoint(ctx, sub.Endpoint)
			failed++
			lastErr = errSend
		} else if errSend != nil {
			failed++
			lastErr = errSend
		} else {
			sent++
		}
	}
	if sent == 0 && lastErr != nil {
		return 0, failed, lastErr
	}
	return sent, failed, nil
}
