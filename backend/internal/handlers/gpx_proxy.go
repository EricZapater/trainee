package handlers

import (
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"trainee-backend/internal/uploader"
)

var allowedGPXHTTPClient = &http.Client{
	Timeout: 10 * time.Second,
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

// fetchAllowedGPX només permet descarregar GPX externs des del host públic configurat a R2 (evita SSRF).
func fetchAllowedGPX(rawURL string, u *uploader.Uploader) ([]byte, bool) {
	if u == nil {
		return nil, false
	}
	allowedHost := u.PublicURLHost()
	if allowedHost == "" {
		return nil, false
	}
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return nil, false
	}
	if !strings.EqualFold(parsed.Host, allowedHost) {
		return nil, false
	}
	resp, err := allowedGPXHTTPClient.Get(parsed.String())
	if err != nil {
		return nil, false
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, false
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 25*1024*1024))
	if err != nil {
		return nil, false
	}
	return body, true
}
