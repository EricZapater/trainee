package webpush

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"io"
	"strings"
	"testing"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/hkdf"
)

func decryptRFC8291ForTest(uaPriv *ecdh.PrivateKey, authSecret, packet []byte) ([]byte, error) {
	salt := packet[0:16]
	idLen := int(packet[20])
	asPubBytes := packet[21 : 21+idLen]
	ciphertext := packet[21+idLen:]

	asPub, err := ecdh.P256().NewPublicKey(asPubBytes)
	if err != nil {
		return nil, err
	}
	ecdhSecret, err := uaPriv.ECDH(asPub)
	if err != nil {
		return nil, err
	}
	uaPubBytes := uaPriv.PublicKey().Bytes()

	keyInfo := make([]byte, 0, 14+len(uaPubBytes)+len(asPubBytes))
	keyInfo = append(keyInfo, []byte("WebPush: info\x00")...)
	keyInfo = append(keyInfo, uaPubBytes...)
	keyInfo = append(keyInfo, asPubBytes...)

	ikm := make([]byte, 32)
	if _, err := io.ReadFull(hkdf.New(sha256.New, ecdhSecret, authSecret, keyInfo), ikm); err != nil {
		return nil, err
	}
	cek := make([]byte, 16)
	if _, err := io.ReadFull(hkdf.New(sha256.New, ikm, salt, []byte("Content-Encoding: aes128gcm\x00")), cek); err != nil {
		return nil, err
	}
	nonce := make([]byte, 12)
	if _, err := io.ReadFull(hkdf.New(sha256.New, ikm, salt, []byte("Content-Encoding: nonce\x00")), nonce); err != nil {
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
	padded, err := aead.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(padded, []byte{0x02}), nil
}

func TestRFC8291RoundTripAndHeaderFormat(t *testing.T) {
	uaPriv, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("failed generating UA key: %v", err)
	}
	authSecret := make([]byte, 16)
	if _, err := rand.Read(authSecret); err != nil {
		t.Fatalf("failed reading auth secret: %v", err)
	}

	uaPubB64 := base64.RawURLEncoding.EncodeToString(uaPriv.PublicKey().Bytes())
	authB64 := base64.RawURLEncoding.EncodeToString(authSecret)
	msg := []byte(`{"title":"TrainEE","body":"Hola corredor!","url":"/missatges"}`)

	encrypted, err := encryptPayload(uaPubB64, authB64, msg)
	if err != nil {
		t.Fatalf("encryptPayload failed: %v", err)
	}
	if len(encrypted) <= 86 {
		t.Fatalf("unexpected short packet length %d", len(encrypted))
	}
	if rs := binary.BigEndian.Uint32(encrypted[16:20]); rs != 4096 {
		t.Fatalf("expected rs=4096, got %d", rs)
	}
	if encrypted[20] != 65 {
		t.Fatalf("expected idlen=65, got %d", encrypted[20])
	}

	decrypted, err := decryptRFC8291ForTest(uaPriv, authSecret, encrypted)
	if err != nil {
		t.Fatalf("decryptRFC8291ForTest failed: %v", err)
	}
	if !bytes.Equal(decrypted, msg) {
		t.Fatalf("decrypted mismatch: got %q, want %q", decrypted, msg)
	}
}

func TestVAPIDKeysAndES256JWT(t *testing.T) {
	pubB64, privB64, err := GenerateVAPIDKeys()
	if err != nil {
		t.Fatalf("GenerateVAPIDKeys failed: %v", err)
	}
	ecdsaKey, err := decodeVAPIDPrivateKey(pubB64, privB64)
	if err != nil {
		t.Fatalf("decodeVAPIDPrivateKey failed: %v", err)
	}

	svc := &Service{
		publicB64:  pubB64,
		privateB64: privB64,
		ecdsaKey:   ecdsaKey,
		subject:    "mailto:hola@trainee.cat",
	}

	authHeader, err := svc.buildVAPIDAuthHeader("https://web.push.apple.com/QABCD")
	if err != nil {
		t.Fatalf("buildVAPIDAuthHeader failed: %v", err)
	}
	if !strings.HasPrefix(authHeader, "vapid t=") || !strings.Contains(authHeader, ", k="+pubB64) {
		t.Fatalf("unexpected VAPID auth header format: %s", authHeader)
	}

	tokenPart := strings.TrimPrefix(strings.Split(authHeader, ", ")[0], "vapid t=")
	parsed, err := jwt.Parse(tokenPart, func(token *jwt.Token) (interface{}, error) {
		return &ecdsaKey.PublicKey, nil
	})
	if err != nil || !parsed.Valid {
		t.Fatalf("VAPID JWT failed signature verification: %v", err)
	}
}

func TestValidateEndpointURL(t *testing.T) {
	blocked := []string{
		"http://fcm.googleapis.com/fcm/send/abc",
		"https://localhost/push",
		"https://127.0.0.1/push",
		"https://169.254.169.254/latest/meta-data",
		"https://10.0.0.1/push",
		"https://192.168.1.1/push",
		"https://service.internal/push",
		"not-a-url",
	}
	for _, raw := range blocked {
		if err := ValidateEndpointURL(raw); err == nil {
			t.Errorf("expected %q to be blocked", raw)
		}
	}

	allowed := []string{
		"https://fcm.googleapis.com/fcm/send/abc123",
		"https://web.push.apple.com/QABCD",
	}
	for _, raw := range allowed {
		if err := ValidateEndpointURL(raw); err != nil {
			t.Errorf("expected %q to be allowed, got: %v", raw, err)
		}
	}
}
