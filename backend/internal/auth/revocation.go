package auth

import (
	"sync"
	"time"
)

const authStateCacheTTL = 15 * time.Second

type cachedAuthState struct {
	actiu        bool
	tokenVersion int
	expiresAt    time.Time
}

var (
	revokedMu     sync.RWMutex
	revokedBefore = make(map[string]time.Time)

	authCacheMu sync.RWMutex
	authCache   = make(map[string]cachedAuthState)
)

// RevokeUserTokensBefore invalida immediatament en memòria tots els tokens JWT emesos abans de t per a un usuari
// i descarta la seva entrada de cache d'estat d'autenticació.
func RevokeUserTokensBefore(userID string, t time.Time) {
	if userID == "" {
		return
	}
	revokedMu.Lock()
	revokedBefore[userID] = t.UTC().Truncate(time.Second)
	revokedMu.Unlock()
	InvalidateAuthStateCache(userID)
}

// IsTokenRevoked retorna true si el token de l'usuari es va emetre abans de l'última revocació registrada.
func IsTokenRevoked(userID string, issuedAt time.Time) bool {
	if userID == "" {
		return false
	}
	revokedMu.RLock()
	cutoff, exists := revokedBefore[userID]
	revokedMu.RUnlock()
	if !exists {
		return false
	}
	return !issuedAt.UTC().After(cutoff)
}

// GetCachedAuthState retorna l'estat cachejat (actiu, tokenVersion) si no ha caducat.
func GetCachedAuthState(userID string) (actiu bool, tokenVersion int, ok bool) {
	if userID == "" {
		return false, 0, false
	}
	authCacheMu.RLock()
	entry, exists := authCache[userID]
	authCacheMu.RUnlock()
	if !exists || time.Now().After(entry.expiresAt) {
		return false, 0, false
	}
	return entry.actiu, entry.tokenVersion, true
}

// SetCachedAuthState desa a la cache l'estat d'autenticació de l'usuari durant authStateCacheTTL.
func SetCachedAuthState(userID string, actiu bool, tokenVersion int) {
	if userID == "" {
		return
	}
	authCacheMu.Lock()
	authCache[userID] = cachedAuthState{
		actiu:        actiu,
		tokenVersion: tokenVersion,
		expiresAt:    time.Now().Add(authStateCacheTTL),
	}
	authCacheMu.Unlock()
}

// InvalidateAuthStateCache elimina immediatament l'entrada de cache d'un usuari.
func InvalidateAuthStateCache(userID string) {
	if userID == "" {
		return
	}
	authCacheMu.Lock()
	delete(authCache, userID)
	authCacheMu.Unlock()
}

// ResetRevocationsForTest neteja l'estat de revocació i la cache d'autenticació (només per tests).
func ResetRevocationsForTest() {
	revokedMu.Lock()
	revokedBefore = make(map[string]time.Time)
	revokedMu.Unlock()
	authCacheMu.Lock()
	authCache = make(map[string]cachedAuthState)
	authCacheMu.Unlock()
}
