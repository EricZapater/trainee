package uploader

import (
	"bytes"
	"context"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestSanitizeSubfolder(t *testing.T) {
	cases := []struct {
		folder   string
		prefix   string
		fallback string
		want     string
	}{
		{"academia/images", "academia", "academia/assets", "academia/images"},
		{"academia/../../etc", "academia", "academia/assets", "academia/assets"},
		{"club/sortides/123/album", "club", "club/assets", "club/sortides/123/album"},
		{"club\\..\\finances", "club", "club/assets", "club/assets"},
		{"finances", "club", "club/assets", "club/assets"},
		{"club-evil/x", "club", "club/assets", "club/assets"},
		{"", "academia", "academia/assets", "academia/assets"},
	}

	for _, tc := range cases {
		if got := SanitizeSubfolder(tc.folder, tc.prefix, tc.fallback); got != tc.want {
			t.Errorf("SanitizeSubfolder(%q, %q) = %q, want %q", tc.folder, tc.prefix, got, tc.want)
		}
	}
}

func TestValidateStorageKeyPrefix(t *testing.T) {
	cases := []struct {
		name     string
		r2Key    string
		urlStr   string
		prefixes []string
		want     bool
	}{
		{"valid_sortida_r2", "club/sortides/abc/album/1.jpg", "https://cdn.example.com/club/sortides/abc/album/1.jpg", []string{"club/sortides/"}, true},
		{"wrong_r2_prefix", "finances/invoice.pdf", "", []string{"club/sortides/"}, false},
		{"traversal_r2", "club/sortides/../../finances/a.pdf", "", []string{"club/sortides/"}, false},
		{"valid_local_url", "", "/api/uploads/club/camps/1/album/a.jpg", []string{"club/camps/"}, true},
		{"wrong_local_url", "", "/api/uploads/finances/secret.pdf", []string{"club/camps/"}, false},
		{"traversal_local_url", "", "/api/uploads/club/camps/../../finances/a.pdf", []string{"club/camps/"}, false},
		{"backslash_key", "club\\sortides\\a.jpg", "", []string{"club/sortides/"}, false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ValidateStorageKeyPrefix(tc.r2Key, tc.urlStr, tc.prefixes...); got != tc.want {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestValidateUploadedFilename(t *testing.T) {
	blocked := []string{"evil.html", "xss.SVG", "shell.php", "app.js", "run.sh", "bad.htm", "mod.mjs"}
	for _, name := range blocked {
		if err := ValidateUploadedFilename(name); err == nil {
			t.Errorf("expected %q to be rejected", name)
		}
	}

	allowed := []string{"photo.jpg", "doc.pdf", "track.gpx", "video.mp4", "image.png", "sheet.csv"}
	for _, name := range allowed {
		if err := ValidateUploadedFilename(name); err != nil {
			t.Errorf("expected %q to be allowed, got: %v", name, err)
		}
	}
}

func TestMaxUploadSizeForFolder(t *testing.T) {
	cases := []struct {
		folder string
		want   int64
	}{
		{"academia/videos", 500 << 20},
		{"academia/videos/sub", 500 << 20},
		{"academia/assets", 50 << 20},
		{"gpx", 20 << 20},
		{"team-races/gpx", 20 << 20},
		{"club/gpx", 20 << 20},
		{"finances", 20 << 20},
		{"forms", 20 << 20},
		{"club/sortides/123/album", 25 << 20},
		{"anuncis", 25 << 20},
	}
	for _, tc := range cases {
		if got := MaxUploadSizeForFolder(tc.folder); got != tc.want {
			t.Errorf("MaxUploadSizeForFolder(%q) = %d, want %d", tc.folder, got, tc.want)
		}
	}
}

func TestValidateUploadedContent(t *testing.T) {
	jpegBytes := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F', 0x00, 0x01}
	pngBytes := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0x00, 0x00, 0x00, 0x0D}
	gifBytes := []byte("GIF89a\x01\x00\x01\x00\x00\x00\x00;")
	webpBytes := []byte("RIFF\x24\x00\x00\x00WEBPVP8 ")
	pdfBytes := []byte("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n")
	zipBytes := []byte{'P', 'K', 0x03, 0x04, 0x14, 0x00, 0x00, 0x00}
	gpxBytes := []byte(`<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1"></gpx>`)
	gpxBOM := append([]byte{0xEF, 0xBB, 0xBF}, gpxBytes...)
	csvBytes := []byte("nom,import\nprova,12.50\n")
	mp4Bytes := []byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'}
	heicBytes := []byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c'}
	elfBytes := []byte{0x7F, 'E', 'L', 'F', 0x02, 0x01, 0x01, 0x00}

	valid := []struct {
		name     string
		data     []byte
		wantMIME string
	}{
		{"a.jpg", jpegBytes, "image/jpeg"},
		{"a.png", pngBytes, "image/png"},
		{"a.gif", gifBytes, "image/gif"},
		{"a.webp", webpBytes, "image/webp"},
		{"a.pdf", pdfBytes, "application/pdf"},
		{"a.docx", zipBytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
		{"a.gpx", gpxBytes, "application/gpx+xml"},
		{"bom.gpx", gpxBOM, "application/gpx+xml"},
		{"a.csv", csvBytes, "text/csv; charset=utf-8"},
		{"a.mp4", mp4Bytes, "video/mp4"},
		{"a.heic", heicBytes, "image/heic"},
	}
	for _, tc := range valid {
		got, err := ValidateUploadedContent(tc.name, tc.data)
		if err != nil {
			t.Errorf("ValidateUploadedContent(%q) unexpected err: %v", tc.name, err)
			continue
		}
		if got != tc.wantMIME {
			t.Errorf("ValidateUploadedContent(%q) = %q, want %q", tc.name, got, tc.wantMIME)
		}
	}

	invalid := []struct {
		label string
		name  string
		data  []byte
	}{
		{"empty", "a.png", nil},
		{"html_as_jpg", "a.jpg", []byte("<!DOCTYPE html><html><script>alert(1)</script></html>")},
		{"svg_as_png", "a.png", []byte(`<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>`)},
		{"script_in_gpx", "a.gpx", []byte(`<?xml version="1.0"?><gpx><script>alert(1)</script></gpx>`)},
		{"shebang_as_txt", "a.txt", []byte("#!/bin/sh\necho hi\n")},
		{"elf_as_pdf", "a.pdf", elfBytes},
		{"pdf_as_png", "a.png", pdfBytes},
	}
	for _, tc := range invalid {
		t.Run(tc.label, func(t *testing.T) {
			if _, err := ValidateUploadedContent(tc.name, tc.data); !errors.Is(err, ErrUploadValidation) {
				t.Fatalf("expected ErrUploadValidation for %s, got %v", tc.label, err)
			}
		})
	}
}

func makeMultipartFileHeader(t *testing.T, fieldName, filename string, content []byte) *multipart.FileHeader {
	t.Helper()
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	part, err := mw.CreateFormFile(fieldName, filename)
	if err != nil {
		t.Fatalf("CreateFormFile: %v", err)
	}
	if _, err := part.Write(content); err != nil {
		t.Fatalf("Write: %v", err)
	}
	if err := mw.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	req := httptest.NewRequest(http.MethodPost, "/", &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	if err := req.ParseMultipartForm(32 << 20); err != nil {
		t.Fatalf("ParseMultipartForm: %v", err)
	}
	fhs := req.MultipartForm.File[fieldName]
	if len(fhs) != 1 {
		t.Fatalf("expected 1 file header, got %d", len(fhs))
	}
	return fhs[0]
}

func TestUploadFileAndAssetRejectOversizedAndDisguised(t *testing.T) {
	origWD, err := os.Getwd()
	if err != nil {
		t.Fatalf("Getwd: %v", err)
	}
	tmp := t.TempDir()
	if err := os.Chdir(tmp); err != nil {
		t.Fatalf("Chdir: %v", err)
	}
	t.Cleanup(func() { _ = os.Chdir(origWD) })

	u := &Uploader{useR2: false}
	ctx := context.Background()

	// Disguised HTML as JPG rejected with ErrUploadValidation
	htmlFH := makeMultipartFileHeader(t, "file", "avatar.jpg", []byte("<html><body>xss</body></html>"))
	if _, err := u.UploadFile(ctx, htmlFH, "material"); !errors.Is(err, ErrUploadValidation) {
		t.Fatalf("UploadFile expected ErrUploadValidation, got %v", err)
	}
	if _, _, err := u.UploadAssetR2(ctx, htmlFH, "club/portades"); !errors.Is(err, ErrUploadValidation) {
		t.Fatalf("UploadAssetR2 expected ErrUploadValidation, got %v", err)
	}

	// Oversized CSV (>20 MiB) rejected in finances with ErrUploadTooLarge
	big := bytes.Repeat([]byte("a"), (20<<20)+10)
	bigFH := makeMultipartFileHeader(t, "file", "doc.csv", big)
	if _, err := u.UploadFile(ctx, bigFH, "finances"); !errors.Is(err, ErrUploadTooLarge) {
		t.Fatalf("UploadFile expected ErrUploadTooLarge, got %v", err)
	}
	if _, _, err := u.UploadAssetR2(ctx, bigFH, "finances"); !errors.Is(err, ErrUploadTooLarge) {
		t.Fatalf("UploadAssetR2 expected ErrUploadTooLarge, got %v", err)
	}

	// Spoofed Size smaller than actual content still rejected
	spoofFH := makeMultipartFileHeader(t, "file", "doc.csv", big)
	spoofFH.Size = 100
	if _, err := u.UploadFile(ctx, spoofFH, "finances"); !errors.Is(err, ErrUploadTooLarge) {
		t.Fatalf("UploadFile spoofed Size expected ErrUploadTooLarge, got %v", err)
	}

	// Valid PNG succeeds and writes under local uploads/
	pngBytes := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0x00, 0x00, 0x00, 0x0D}
	okFH := makeMultipartFileHeader(t, "file", "logo.png", pngBytes)
	urlStr, err := u.UploadFile(ctx, okFH, "material")
	if err != nil {
		t.Fatalf("UploadFile valid PNG failed: %v", err)
	}
	if !strings.HasPrefix(urlStr, "/api/uploads/material/") {
		t.Fatalf("unexpected local url: %s", urlStr)
	}
}
