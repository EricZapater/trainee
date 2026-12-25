package auth

import (
	"crypto/rand"
	"crypto/rsa"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"trainee-backend/internal/models"
)

func TestGenerateAndValidateToken(t *testing.T) {
	const secret = "super-secret-test-key-with-at-least-32-bytes"
	user := models.Usuari{ID: "u-123", Rol: "atleta", Nom: "Laia"}

	tok, err := GenerateToken(user, secret)
	if err != nil {
		t.Fatalf("GenerateToken failed: %v", err)
	}

	claims, err := ValidateToken(tok, secret)
	if err != nil {
		t.Fatalf("ValidateToken failed: %v", err)
	}
	if claims.Subject != "u-123" || claims.Rol != "atleta" || claims.Nom != "Laia" {
		t.Fatalf("unexpected claims: %+v", claims)
	}
}

func TestGenerateMagicLinkToken(t *testing.T) {
	const secret = "super-secret-test-key-with-at-least-32-bytes"

	tok, err := GenerateMagicLinkToken("u-magic", secret)
	if err != nil {
		t.Fatalf("GenerateMagicLinkToken failed: %v", err)
	}

	claims, err := ValidateToken(tok, secret)
	if err != nil {
		t.Fatalf("ValidateToken failed: %v", err)
	}
	if claims.Subject != "u-magic" || claims.Rol != "magic_link" {
		t.Fatalf("unexpected magic link claims: %+v", claims)
	}
}

func TestValidateTokenRejectsWrongSecretExpiredAndWrongAlg(t *testing.T) {
	const secret = "super-secret-test-key-with-at-least-32-bytes"

	tok, err := GenerateToken(models.Usuari{ID: "u-1", Rol: "admin", Nom: "Admin"}, secret)
	if err != nil {
		t.Fatalf("GenerateToken failed: %v", err)
	}
	if _, err := ValidateToken(tok, "wrong-secret"); err == nil {
		t.Fatal("expected error for wrong secret")
	}

	expired := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "u-expired",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-1 * time.Hour)),
		},
		Rol: "atleta",
	})
	expStr, err := expired.SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("sign expired failed: %v", err)
	}
	if _, err := ValidateToken(expStr, secret); err == nil {
		t.Fatal("expected error for expired token")
	}

	rsaKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("rsa keygen failed: %v", err)
	}
	rsaTok := jwt.NewWithClaims(jwt.SigningMethodRS256, Claims{
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "u-rsa",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
		Rol: "admin",
	})
	rsaStr, err := rsaTok.SignedString(rsaKey)
	if err != nil {
		t.Fatalf("sign rsa failed: %v", err)
	}
	if _, err := ValidateToken(rsaStr, secret); err == nil {
		t.Fatal("expected error for unexpected signing algorithm")
	}
}
