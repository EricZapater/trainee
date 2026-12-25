package middleware

import (
	"crypto/rand"
	"encoding/hex"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// RequestID assigna un identificador únic X-Request-Id a cada petició per a traçabilitat de logs i errors.
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		rid := strings.TrimSpace(c.GetHeader("X-Request-Id"))
		if rid == "" || len(rid) > 128 {
			var b [12]byte
			if _, err := rand.Read(b[:]); err == nil {
				rid = hex.EncodeToString(b[:])
			} else {
				rid = time.Now().Format("20060102150405.000000")
			}
		}
		c.Set("request_id", rid)
		c.Writer.Header().Set("X-Request-Id", rid)
		c.Next()
	}
}

// SecurityHeaders afegeix capçaleres HTTP de seguretat bàsiques a totes les respostes.
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.Writer.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "SAMEORIGIN")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		c.Next()
	}
}

type rateLimitBucket struct {
	count   int
	resetAt time.Time
}

// RateLimit implementa un limitador per IP de finestra fixa amb neteja periòdica de memòria.
func RateLimit(maxReqs int, window time.Duration) gin.HandlerFunc {
	var (
		mu          sync.Mutex
		buckets     = make(map[string]*rateLimitBucket)
		lastCleanup = time.Now()
	)

	return func(c *gin.Context) {
		now := time.Now()
		ip := c.ClientIP()

		mu.Lock()
		if now.Sub(lastCleanup) > window {
			for k, b := range buckets {
				if now.After(b.resetAt) {
					delete(buckets, k)
				}
			}
			lastCleanup = now
		}

		b, ok := buckets[ip]
		if !ok || now.After(b.resetAt) {
			buckets[ip] = &rateLimitBucket{count: 1, resetAt: now.Add(window)}
			mu.Unlock()
			c.Next()
			return
		}

		b.count++
		exceeded := b.count > maxReqs
		mu.Unlock()

		if exceeded {
			c.JSON(http.StatusTooManyRequests, gin.H{"error": "massa peticions; torna-ho a provar més tard"})
			c.Abort()
			return
		}
		c.Next()
	}
}
