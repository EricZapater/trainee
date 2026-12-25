package observability

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func init() {
	gin.SetMode(gin.TestMode)
}

func TestNewLoggerEmitsJSONAndRespectsLevel(t *testing.T) {
	var buf bytes.Buffer
	logger := NewLogger(&buf, "trainee-backend", "pre", "json", "warn")

	logger.Info("ignored_info")
	logger.Error("boom", slog.String("request_id", "abc123"))

	out := strings.TrimSpace(buf.String())
	if out == "" {
		t.Fatal("expected JSON log line, got empty output")
	}
	if strings.Contains(out, "ignored_info") {
		t.Fatalf("expected info log to be filtered out at warn level, got: %s", out)
	}

	var parsed map[string]any
	if err := json.Unmarshal([]byte(out), &parsed); err != nil {
		t.Fatalf("expected valid JSON log line, got err=%v raw=%q", err, out)
	}
	if parsed["service"] != "trainee-backend" || parsed["env"] != "pre" || parsed["msg"] != "boom" || parsed["request_id"] != "abc123" {
		t.Fatalf("unexpected JSON fields: %#v", parsed)
	}
}

func TestMetricsMiddlewareAndFormats(t *testing.T) {
	var logBuf bytes.Buffer
	logger := NewLogger(&logBuf, "trainee-backend", "test", "json", "info")
	reg := NewRegistry("trainee-backend", "test")
	reg.SetDBPoolProvider(func() DBPoolSnapshot {
		return DBPoolSnapshot{AcquiredConns: 3, IdleConns: 5, TotalConns: 8, MaxConns: 25, AcquireCount: 42}
	})
	reg.SetWorkerPoolProvider(func() WorkerPoolSnapshot {
		return WorkerPoolSnapshot{Queued: 2, Capacity: 256, Submitted: 17, Fallbacks: 1, Panics: 0}
	})

	r := gin.New()
	r.Use(reg.GinMiddleware(logger))
	r.GET("/api/items/:id", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"ok": true})
	})
	r.POST("/api/fail", func(c *gin.Context) {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "boom"})
	})
	r.GET("/metrics", reg.Handler("secret-token"))

	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodGet, "/api/items/1", nil),
		httptest.NewRequest(http.MethodGet, "/api/items/2", nil),
		httptest.NewRequest(http.MethodPost, "/api/fail", nil),
		httptest.NewRequest(http.MethodGet, "/nope/random", nil),
	} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
	}

	// Prometheus exposition format
	promReq := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	promReq.Header.Set("Authorization", "Bearer secret-token")
	promRec := httptest.NewRecorder()
	r.ServeHTTP(promRec, promReq)

	if promRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for Prometheus /metrics, got %d: %s", promRec.Code, promRec.Body.String())
	}
	if ct := promRec.Header().Get("Content-Type"); !strings.Contains(ct, "text/plain") {
		t.Fatalf("unexpected Prometheus Content-Type: %q", ct)
	}
	body := promRec.Body.String()
	for _, want := range []string{
		"# HELP trainee_http_requests_total",
		"# TYPE trainee_http_requests_total counter",
		`trainee_http_requests_total{method="GET",route="/api/items/:id",status_class="2xx"} 2`,
		`trainee_http_requests_total{method="POST",route="/api/fail",status_class="5xx"} 1`,
		`trainee_http_requests_total{method="GET",route="unmatched",status_class="4xx"} 1`,
		"trainee_http_request_duration_seconds_count 4",
		"trainee_db_pool_acquired_conns 3",
		"trainee_db_pool_max_conns 25",
		"trainee_worker_pool_queued 2",
		"trainee_worker_pool_fallbacks_total 1",
		"trainee_go_goroutines",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("expected Prometheus output to contain %q, got:\n%s", want, body)
		}
	}

	// JSON format via ?format=json and Accept header
	for _, tc := range []struct {
		name   string
		target string
		accept string
	}{
		{name: "query", target: "/metrics?format=json"},
		{name: "accept", target: "/metrics", accept: "application/json"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, tc.target, nil)
			req.Header.Set("X-Metrics-Token", "secret-token")
			if tc.accept != "" {
				req.Header.Set("Accept", tc.accept)
			}
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
			}
			var payload struct {
				Service string `json:"service"`
				HTTP    struct {
					Total     int64 `json:"total"`
					Status2xx int64 `json:"status_2xx"`
					Status4xx int64 `json:"status_4xx"`
					Status5xx int64 `json:"status_5xx"`
				} `json:"http"`
				DBPool struct {
					AcquiredConns int32 `json:"acquired_conns"`
					MaxConns      int32 `json:"max_conns"`
				} `json:"db_pool"`
				WorkerPool struct {
					Submitted int64 `json:"submitted"`
					Fallbacks int64 `json:"fallbacks"`
				} `json:"worker_pool"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
				t.Fatalf("invalid JSON payload: %v", err)
			}
			if payload.Service != "trainee-backend" || payload.HTTP.Total != 4 || payload.HTTP.Status2xx != 2 || payload.HTTP.Status4xx != 1 || payload.HTTP.Status5xx != 1 {
				t.Fatalf("unexpected HTTP summary: %+v", payload.HTTP)
			}
			if payload.DBPool.AcquiredConns != 3 || payload.DBPool.MaxConns != 25 || payload.WorkerPool.Submitted != 17 || payload.WorkerPool.Fallbacks != 1 {
				t.Fatalf("unexpected pool snapshots: db=%+v wp=%+v", payload.DBPool, payload.WorkerPool)
			}
		})
	}
}

func TestMetricsAuthGuard(t *testing.T) {
	reg := NewRegistry("trainee-backend", "production")

	t.Run("with_token", func(t *testing.T) {
		r := gin.New()
		r.GET("/metrics", reg.Handler("my-secret"))

		for _, tc := range []struct {
			name string
			hdr  string
			val  string
			want int
		}{
			{name: "missing", want: http.StatusUnauthorized},
			{name: "wrong", hdr: "Authorization", val: "Bearer wrong", want: http.StatusUnauthorized},
			{name: "bearer_ok", hdr: "Authorization", val: "Bearer my-secret", want: http.StatusOK},
			{name: "header_ok", hdr: "X-Metrics-Token", val: "my-secret", want: http.StatusOK},
		} {
			req := httptest.NewRequest(http.MethodGet, "/metrics", nil)
			if tc.hdr != "" {
				req.Header.Set(tc.hdr, tc.val)
			}
			rec := httptest.NewRecorder()
			r.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("%s: expected %d, got %d", tc.name, tc.want, rec.Code)
			}
		}
	})

	t.Run("without_token", func(t *testing.T) {
		r := gin.New()
		r.GET("/metrics", reg.Handler(""))

		forwarded := httptest.NewRequest(http.MethodGet, "/metrics", nil)
		forwarded.RemoteAddr = "127.0.0.1:1234"
		forwarded.Header.Set("X-Forwarded-For", "203.0.113.10")
		recFwd := httptest.NewRecorder()
		r.ServeHTTP(recFwd, forwarded)
		if recFwd.Code != http.StatusForbidden {
			t.Fatalf("expected 403 when X-Forwarded-For present without token, got %d", recFwd.Code)
		}

		publicIP := httptest.NewRequest(http.MethodGet, "/metrics", nil)
		publicIP.RemoteAddr = "203.0.113.10:4321"
		recPub := httptest.NewRecorder()
		r.ServeHTTP(recPub, publicIP)
		if recPub.Code != http.StatusForbidden {
			t.Fatalf("expected 403 for public RemoteAddr without token, got %d", recPub.Code)
		}

		loopback := httptest.NewRequest(http.MethodGet, "/metrics", nil)
		loopback.RemoteAddr = "127.0.0.1:5678"
		recLoop := httptest.NewRecorder()
		r.ServeHTTP(recLoop, loopback)
		if recLoop.Code != http.StatusOK {
			t.Fatalf("expected 200 for direct loopback without token, got %d", recLoop.Code)
		}
	})
}
