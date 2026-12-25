package uploader

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/google/uuid"
)

type Uploader struct {
	s3Client      *s3.Client
	presignClient *s3.PresignClient
	bucketName    string
	publicURL     string
	useR2         bool
	statsMu       sync.Mutex
	cachedStats   *R2StorageStats
	cachedStatsAt time.Time
}

type R2FolderUsage struct {
	Prefix     string  `json:"prefix"`
	Label      string  `json:"label"`
	FilesCount int     `json:"files_count"`
	TotalBytes int64   `json:"total_bytes"`
	Percent    float64 `json:"percent"`
}

type R2FileSummary struct {
	Key          string    `json:"key"`
	URL          string    `json:"url"`
	Folder       string    `json:"folder"`
	SizeBytes    int64     `json:"size_bytes"`
	LastModified time.Time `json:"last_modified"`
}

type R2StorageStats struct {
	UseR2              bool            `json:"use_r2"`
	BucketName         string          `json:"bucket_name"`
	FreeTierLimitBytes int64           `json:"free_tier_limit_bytes"`
	TotalBytes         int64           `json:"total_bytes"`
	TotalFiles         int             `json:"total_files"`
	UsagePercent       float64         `json:"usage_percent"`
	Folders            []R2FolderUsage `json:"folders"`
	TopFiles           []R2FileSummary `json:"top_files"`
	CachedAt           time.Time       `json:"cached_at"`
	FromCache          bool            `json:"from_cache"`
}

func NewUploader() (*Uploader, error) {
	accessKeyID := os.Getenv("R2_ACCESS_KEY_ID")
	secretAccessKey := os.Getenv("R2_SECRET_ACCESS_KEY")
	accountID := os.Getenv("R2_ACCOUNT_ID")
	bucketName := os.Getenv("R2_BUCKET_NAME")
	publicURL := os.Getenv("R2_PUBLIC_URL")

	if accessKeyID == "" || secretAccessKey == "" || accountID == "" || bucketName == "" || publicURL == "" {
		// Fallback to local storage
		log.Println("Avis: R2 no configurat completament. S'utilitzara l'emmagatzematge local ./uploads.")
		return &Uploader{useR2: false}, nil
	}

	r2Endpoint := fmt.Sprintf("https://%s.r2.cloudflarestorage.com", accountID)

	cfg, err := config.LoadDefaultConfig(context.TODO(),
		config.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(accessKeyID, secretAccessKey, "")),
		config.WithRegion("auto"),
	)
	if err != nil {
		log.Printf("Avis: Error carregant configuracio R2 (%v). S'utilitzara fallback local.", err)
		return &Uploader{useR2: false}, nil
	}

	client := s3.NewFromConfig(cfg, func(o *s3.Options) {
		o.BaseEndpoint = aws.String(r2Endpoint)
	})

	u := &Uploader{
		s3Client:      client,
		presignClient: s3.NewPresignClient(client),
		bucketName:    bucketName,
		publicURL:     publicURL,
		useR2:         true,
	}

	// Configurar CORS al bucket R2 de forma asíncrona per habilitar pujades directes Browser -> R2 (PUT) i streaming Range (GET)
	go u.ensureBucketCORS()

	return u, nil
}

func (u *Uploader) ensureBucketCORS() {
	if !u.useR2 || u.s3Client == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	allowedOrigins := []string{}
	if envOrigins := strings.TrimSpace(os.Getenv("ALLOWED_ORIGINS")); envOrigins != "" {
		for _, o := range strings.Split(envOrigins, ",") {
			if trimmed := strings.TrimSpace(o); trimmed != "" {
				allowedOrigins = append(allowedOrigins, trimmed)
			}
		}
	} else if feURL := strings.TrimSpace(os.Getenv("FRONTEND_URL")); feURL != "" {
		allowedOrigins = append(allowedOrigins, strings.TrimSuffix(feURL, "/"))
	}
	if len(allowedOrigins) == 0 {
		allowedOrigins = []string{"*"}
	}

	maxAge := int32(86400)
	_, err := u.s3Client.PutBucketCors(ctx, &s3.PutBucketCorsInput{
		Bucket: aws.String(u.bucketName),
		CORSConfiguration: &types.CORSConfiguration{
			CORSRules: []types.CORSRule{
				{
					AllowedOrigins: allowedOrigins,
					AllowedMethods: []string{"GET", "PUT", "HEAD"},
					AllowedHeaders: []string{"*"},
					ExposeHeaders:  []string{"ETag", "Content-Length", "Content-Range", "Accept-Ranges"},
					MaxAgeSeconds:  &maxAge,
				},
			},
		},
	})
	if err != nil {
		log.Printf("Avis: No s'ha pogut actualitzar automaticament la politica CORS d'R2 (%v).", err)
	} else {
		log.Println("✓ Politica CORS de Cloudflare R2 verificada per a pujades directes i streaming d'Academia.")
	}
}

func (u *Uploader) UseR2() bool {
	return u.useR2
}

func (u *Uploader) PublicURLForKey(key string) string {
	if !u.useR2 || u.publicURL == "" || key == "" {
		return ""
	}
	return fmt.Sprintf("%s/%s", strings.TrimSuffix(u.publicURL, "/"), strings.TrimPrefix(key, "/"))
}

// GeneratePresignedPutURL signa una URL temporal perquè el navegador pugi un vídeo/fitxer pesat directament a Cloudflare R2.
func (u *Uploader) GeneratePresignedPutURL(ctx context.Context, folder, filename, contentType string, ttl time.Duration) (uploadURL string, r2Key string, pubURL string, err error) {
	if !u.useR2 || u.presignClient == nil {
		return "", "", "", fmt.Errorf("cloudflare R2 no està configurat per a pujades presignades")
	}
	ext := strings.ToLower(filepath.Ext(filename))
	if ext == "" {
		ext = ".mp4"
	}
	newFilename := fmt.Sprintf("%d_%s%s", time.Now().UnixNano(), uuid.New().String(), ext)
	r2Key = fmt.Sprintf("%s/%s", strings.Trim(folder, "/"), newFilename)

	in := &s3.PutObjectInput{
		Bucket: aws.String(u.bucketName),
		Key:    aws.String(r2Key),
	}
	if contentType != "" {
		in.ContentType = aws.String(contentType)
	}

	presigned, err := u.presignClient.PresignPutObject(ctx, in, s3.WithPresignExpires(ttl))
	if err != nil {
		return "", "", "", fmt.Errorf("error generant presigned PUT URL d'R2: %w", err)
	}
	return presigned.URL, r2Key, u.PublicURLForKey(r2Key), nil
}

// GeneratePresignedGetURL signa una URL temporal (ex. 3h) per reproduir vídeos privats o descarregar recursos des de R2.
func (u *Uploader) GeneratePresignedGetURL(ctx context.Context, r2Key string, ttl time.Duration) (string, error) {
	if !u.useR2 || u.presignClient == nil || strings.TrimSpace(r2Key) == "" {
		return "", fmt.Errorf("R2 presign no disponible")
	}
	presigned, err := u.presignClient.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(u.bucketName),
		Key:    aws.String(r2Key),
	}, s3.WithPresignExpires(ttl))
	if err != nil {
		return "", err
	}
	return presigned.URL, nil
}

// GetR2ObjectBytes descarrega els bytes d'un fitxer emmagatzemat a R2 (o del disc local si no hi ha R2), ex. per servir tracks GPX sense CORS.
func (u *Uploader) GetR2ObjectBytes(ctx context.Context, r2Key, fallbackURL string) ([]byte, string, error) {
	if u.useR2 && u.s3Client != nil && strings.TrimSpace(r2Key) != "" {
		out, err := u.s3Client.GetObject(ctx, &s3.GetObjectInput{
			Bucket: aws.String(u.bucketName),
			Key:    aws.String(r2Key),
		})
		if err == nil {
			defer out.Body.Close()
			data, errRead := io.ReadAll(out.Body)
			if errRead == nil {
				ct := "application/gpx+xml"
				if out.ContentType != nil && *out.ContentType != "" {
					ct = *out.ContentType
				}
				return data, ct, nil
			}
			return nil, "", errRead
		}
		return nil, "", err
	}

	if strings.HasPrefix(fallbackURL, "/api/uploads/") {
		rel := strings.TrimPrefix(fallbackURL, "/api/uploads/")
		cleanPath := filepath.Clean(filepath.Join("uploads", rel))
		if strings.HasPrefix(cleanPath, "uploads"+string(filepath.Separator)) || cleanPath == "uploads" {
			data, err := os.ReadFile(cleanPath)
			if err != nil {
				return nil, "", err
			}
			return data, "application/gpx+xml", nil
		}
	}
	return nil, "", fmt.Errorf("fitxer no disponible")
}

// DeleteR2Object esborra un objecte de Cloudflare R2 (o del directori local en entorn dev) perquè no quedi brossa al servidor ni al bucket.
func (u *Uploader) DeleteR2Object(ctx context.Context, r2Key string, fallbackURL string) error {
	cleanKey := strings.TrimSpace(r2Key)
	if cleanKey != "" && u.useR2 && u.s3Client != nil {
		_, err := u.s3Client.DeleteObject(ctx, &s3.DeleteObjectInput{
			Bucket: aws.String(u.bucketName),
			Key:    aws.String(cleanKey),
		})
		if err != nil {
			log.Printf("Avis: No s'ha pogut esborrar l'objecte R2 (%s): %v", cleanKey, err)
			return err
		}
		u.InvalidateStorageStatsCache()
		return nil
	}

	if strings.HasPrefix(fallbackURL, "/api/uploads/") {
		rel := strings.TrimPrefix(fallbackURL, "/api/uploads/")
		cleanPath := filepath.Clean(filepath.Join("uploads", rel))
		if strings.HasPrefix(cleanPath, "uploads"+string(filepath.Separator)) {
			if err := os.Remove(cleanPath); err != nil && !os.IsNotExist(err) {
				return err
			}
			u.InvalidateStorageStatsCache()
		}
	}
	return nil
}

func (u *Uploader) InvalidateStorageStatsCache() {
	u.statsMu.Lock()
	u.cachedStats = nil
	u.statsMu.Unlock()
}

func folderLabelForPrefix(prefix string) string {
	switch prefix {
	case "academia":
		return "Acadèmia TrainEE (Vídeos, PDFs i Portades)"
	case "club":
		return "Club · Sortides i Àlbums Hoffman"
	case "finances":
		return "Finances i Factures"
	case "gpx":
		return "Tracks GPX (Curses)"
	case "anuncis":
		return "Tauler d'Anuncis"
	case "material":
		return "Equipament i Material"
	case "forms":
		return "Formularis Dinàmics"
	default:
		return "Altres (" + prefix + ")"
	}
}

func (u *Uploader) GetR2StorageStats(ctx context.Context, forceRefresh bool) (*R2StorageStats, error) {
	u.statsMu.Lock()
	if !forceRefresh && u.cachedStats != nil && time.Since(u.cachedStatsAt) < 5*time.Minute {
		copyStats := *u.cachedStats
		copyStats.FromCache = true
		u.statsMu.Unlock()
		return &copyStats, nil
	}
	u.statsMu.Unlock()

	const freeTierLimitBytes int64 = 10 * 1024 * 1024 * 1024 // 10 GiB gratuïts de Cloudflare R2

	folderMap := map[string]*R2FolderUsage{}
	allFiles := make([]R2FileSummary, 0, 256)
	var totalBytes int64
	var totalFiles int

	addEntry := func(key string, size int64, modTime time.Time, url string) {
		normKey := strings.TrimPrefix(filepath.ToSlash(key), "/")
		parts := strings.SplitN(normKey, "/", 2)
		prefix := "altres"
		if len(parts) > 1 && parts[0] != "" {
			prefix = parts[0]
		}
		if folderMap[prefix] == nil {
			folderMap[prefix] = &R2FolderUsage{
				Prefix: prefix,
				Label:  folderLabelForPrefix(prefix),
			}
		}
		folderMap[prefix].FilesCount++
		folderMap[prefix].TotalBytes += size
		totalBytes += size
		totalFiles++

		allFiles = append(allFiles, R2FileSummary{
			Key:          normKey,
			URL:          url,
			Folder:       prefix,
			SizeBytes:    size,
			LastModified: modTime,
		})
	}

	if u.useR2 && u.s3Client != nil {
		paginator := s3.NewListObjectsV2Paginator(u.s3Client, &s3.ListObjectsV2Input{
			Bucket: aws.String(u.bucketName),
		})
		for paginator.HasMorePages() {
			page, err := paginator.NextPage(ctx)
			if err != nil {
				return nil, fmt.Errorf("error llistant objectes de Cloudflare R2: %w", err)
			}
			for _, obj := range page.Contents {
				key := aws.ToString(obj.Key)
				size := aws.ToInt64(obj.Size)
				mod := aws.ToTime(obj.LastModified)
				addEntry(key, size, mod, u.PublicURLForKey(key))
			}
		}
	} else {
		_ = filepath.WalkDir("uploads", func(path string, d fs.DirEntry, errWalk error) error {
			if errWalk != nil || d == nil || d.IsDir() {
				return nil
			}
			info, errInfo := d.Info()
			if errInfo != nil {
				return nil
			}
			rel := strings.TrimPrefix(filepath.ToSlash(path), "uploads/")
			addEntry(rel, info.Size(), info.ModTime(), "/api/uploads/"+rel)
			return nil
		})
	}

	folders := make([]R2FolderUsage, 0, len(folderMap))
	for _, f := range folderMap {
		if totalBytes > 0 {
			f.Percent = float64(f.TotalBytes) * 100 / float64(totalBytes)
		}
		folders = append(folders, *f)
	}
	sort.Slice(folders, func(i, j int) bool {
		return folders[i].TotalBytes > folders[j].TotalBytes
	})

	sort.Slice(allFiles, func(i, j int) bool {
		return allFiles[i].SizeBytes > allFiles[j].SizeBytes
	})
	if len(allFiles) > 15 {
		allFiles = allFiles[:15]
	}

	usagePct := float64(totalBytes) * 100 / float64(freeTierLimitBytes)
	now := time.Now()
	stats := &R2StorageStats{
		UseR2:              u.useR2,
		BucketName:         u.bucketName,
		FreeTierLimitBytes: freeTierLimitBytes,
		TotalBytes:         totalBytes,
		TotalFiles:         totalFiles,
		UsagePercent:       usagePct,
		Folders:            folders,
		TopFiles:           allFiles,
		CachedAt:           now,
		FromCache:          false,
	}

	u.statsMu.Lock()
	u.cachedStats = stats
	u.cachedStatsAt = now
	u.statsMu.Unlock()

	copyOut := *stats
	return &copyOut, nil
}

var (
	// ErrUploadValidation indica que el fitxer pujat no compleix les regles de tipus, nom o contingut (HTTP 400).
	ErrUploadValidation = errors.New("fitxer no vàlid")
	// ErrUploadTooLarge indica que el fitxer supera la mida màxima permesa per a la seva categoria (HTTP 413).
	ErrUploadTooLarge = errors.New("el fitxer supera la mida màxima permesa")
)

var blockedUploadExtensions = map[string]bool{
	".html":  true,
	".htm":   true,
	".xhtml": true,
	".svg":   true,
	".js":    true,
	".mjs":   true,
	".cjs":   true,
	".php":   true,
	".sh":    true,
	".bat":   true,
	".exe":   true,
	".dll":   true,
}

var blockedDetectedMIMEs = map[string]bool{
	"text/html":                  true,
	"application/xhtml+xml":      true,
	"image/svg+xml":              true,
	"application/x-msdownload":   true,
	"application/x-dosexec":      true,
	"application/x-executable":   true,
	"application/x-elf":          true,
	"application/x-mach-binary":  true,
}

func normalizeCleanFolder(folder string) (string, error) {
	cleanFolder := strings.Trim(path.Clean("/"+strings.ReplaceAll(strings.TrimSpace(folder), "\\", "/")), "/")
	if cleanFolder == "" || cleanFolder == "." || strings.Contains(folder, "..") {
		return "", fmt.Errorf("%w: carpeta de destinació invàlida", ErrUploadValidation)
	}
	return cleanFolder, nil
}

// MaxUploadSizeForFolder retorna el límit màxim en bytes segons la categoria/carpeta de destinació.
func MaxUploadSizeForFolder(folder string) int64 {
	clean := strings.ToLower(strings.Trim(path.Clean("/"+strings.ReplaceAll(strings.TrimSpace(folder), "\\", "/")), "/"))
	switch {
	case clean == "academia/videos" || strings.HasPrefix(clean, "academia/videos/"):
		return 500 << 20 // 500 MiB
	case clean == "academia" || strings.HasPrefix(clean, "academia/"):
		return 50 << 20 // 50 MiB
	case clean == "gpx" || strings.HasSuffix(clean, "/gpx"):
		return 20 << 20 // 20 MiB
	case clean == "finances" || strings.HasPrefix(clean, "finances/") || clean == "forms" || strings.HasPrefix(clean, "forms/"):
		return 20 << 20 // 20 MiB
	default:
		return 25 << 20 // 25 MiB
	}
}

// ValidateUploadedFilename rebutja extensions de fitxer actives/perilloses (Stored XSS / execució).
func ValidateUploadedFilename(filename string) error {
	ext := strings.ToLower(strings.TrimSpace(filepath.Ext(filename)))
	if blockedUploadExtensions[ext] {
		return fmt.Errorf("%w: tipus de fitxer no permès (%s)", ErrUploadValidation, ext)
	}
	return nil
}

// ValidateUploadedContent valida magic bytes (http.DetectContentType), bloqueja payloads actius
// i comprova coherència entre l'extensió i el contingut real. Retorna el Content-Type segur canònic.
func ValidateUploadedContent(filename string, sniff []byte) (string, error) {
	if err := ValidateUploadedFilename(filename); err != nil {
		return "", err
	}
	if len(sniff) == 0 {
		return "", fmt.Errorf("%w: el fitxer està buit", ErrUploadValidation)
	}

	ext := strings.ToLower(strings.TrimSpace(filepath.Ext(filename)))
	cleanSniff := bytes.TrimPrefix(sniff, []byte{0xEF, 0xBB, 0xBF})
	detectedRaw := http.DetectContentType(sniff)
	detected := strings.ToLower(strings.TrimSpace(strings.Split(detectedRaw, ";")[0]))
	trimmedLower := strings.ToLower(strings.TrimSpace(string(cleanSniff)))

	if blockedDetectedMIMEs[detected] {
		return "", fmt.Errorf("%w: contingut no permès (%s)", ErrUploadValidation, detected)
	}
	if bytes.HasPrefix(bytes.TrimSpace(cleanSniff), []byte("#!")) {
		return "", fmt.Errorf("%w: no es permeten scripts executables", ErrUploadValidation)
	}
	if strings.HasPrefix(detected, "text/") || strings.Contains(detected, "xml") {
		if strings.Contains(trimmedLower, "<script") ||
			strings.HasPrefix(trimmedLower, "<!doctype html") ||
			strings.HasPrefix(trimmedLower, "<html") ||
			strings.Contains(trimmedLower, "<svg") {
			return "", fmt.Errorf("%w: contingut HTML o SVG no permès", ErrUploadValidation)
		}
	}

	isISOBMFF := len(sniff) >= 8 && bytes.Equal(sniff[4:8], []byte("ftyp"))

	switch ext {
	case ".jpg", ".jpeg":
		if detected != "image/jpeg" {
			return "", fmt.Errorf("%w: el contingut no correspon a una imatge JPEG", ErrUploadValidation)
		}
		return "image/jpeg", nil
	case ".png":
		if detected != "image/png" {
			return "", fmt.Errorf("%w: el contingut no correspon a una imatge PNG", ErrUploadValidation)
		}
		return "image/png", nil
	case ".gif":
		if detected != "image/gif" {
			return "", fmt.Errorf("%w: el contingut no correspon a una imatge GIF", ErrUploadValidation)
		}
		return "image/gif", nil
	case ".webp":
		if detected != "image/webp" {
			return "", fmt.Errorf("%w: el contingut no correspon a una imatge WebP", ErrUploadValidation)
		}
		return "image/webp", nil
	case ".pdf":
		if detected != "application/pdf" {
			return "", fmt.Errorf("%w: el contingut no correspon a un document PDF", ErrUploadValidation)
		}
		return "application/pdf", nil
	case ".zip":
		if detected != "application/zip" {
			return "", fmt.Errorf("%w: el contingut no correspon a un fitxer ZIP", ErrUploadValidation)
		}
		return "application/zip", nil
	case ".docx":
		if detected != "application/zip" {
			return "", fmt.Errorf("%w: el contingut no correspon a un document DOCX", ErrUploadValidation)
		}
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document", nil
	case ".xlsx":
		if detected != "application/zip" {
			return "", fmt.Errorf("%w: el contingut no correspon a un full de càlcul XLSX", ErrUploadValidation)
		}
		return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", nil
	case ".pptx":
		if detected != "application/zip" {
			return "", fmt.Errorf("%w: el contingut no correspon a una presentació PPTX", ErrUploadValidation)
		}
		return "application/vnd.openxmlformats-officedocument.presentationml.presentation", nil
	case ".gpx":
		if (detected != "text/xml" && detected != "application/xml" && detected != "text/plain") ||
			(!strings.HasPrefix(trimmedLower, "<?xml") && !strings.HasPrefix(trimmedLower, "<gpx")) {
			return "", fmt.Errorf("%w: el contingut no correspon a un track GPX/XML vàlid", ErrUploadValidation)
		}
		return "application/gpx+xml", nil
	case ".csv":
		if detected != "text/plain" {
			return "", fmt.Errorf("%w: el contingut no correspon a un fitxer CSV de text", ErrUploadValidation)
		}
		return "text/csv; charset=utf-8", nil
	case ".txt":
		if detected != "text/plain" {
			return "", fmt.Errorf("%w: el contingut no correspon a un fitxer de text", ErrUploadValidation)
		}
		return "text/plain; charset=utf-8", nil
	case ".mp4", ".m4v":
		if detected != "video/mp4" && detected != "video/quicktime" && !(detected == "application/octet-stream" && isISOBMFF) {
			return "", fmt.Errorf("%w: el contingut no correspon a un vídeo MP4 vàlid", ErrUploadValidation)
		}
		return "video/mp4", nil
	case ".mov":
		if detected != "video/quicktime" && detected != "video/mp4" && !(detected == "application/octet-stream" && isISOBMFF) {
			return "", fmt.Errorf("%w: el contingut no correspon a un vídeo MOV vàlid", ErrUploadValidation)
		}
		return "video/quicktime", nil
	case ".heic", ".heif":
		if detected != "image/heic" && detected != "image/heif" && !(detected == "application/octet-stream" && isISOBMFF) {
			return "", fmt.Errorf("%w: el contingut no correspon a una imatge HEIC/HEIF vàlida", ErrUploadValidation)
		}
		if ext == ".heif" {
			return "image/heif", nil
		}
		return "image/heic", nil
	default:
		if detectedRaw == "" {
			return "application/octet-stream", nil
		}
		return detected, nil
	}
}

func readUploadSniff(file multipart.File) ([]byte, error) {
	buf := make([]byte, 512)
	n, err := io.ReadFull(file, buf)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		return nil, fmt.Errorf("error llegint capçalera del fitxer: %w", err)
	}
	return buf[:n], nil
}

func rewindOrMultiReader(file multipart.File, sniff []byte) io.Reader {
	if seeker, ok := file.(io.Seeker); ok {
		if _, err := seeker.Seek(0, io.SeekStart); err == nil {
			return file
		}
	}
	return io.MultiReader(bytes.NewReader(sniff), file)
}

func formatMaxBytesMB(maxBytes int64) int64 {
	return maxBytes >> 20
}

// SanitizeSubfolder neteja una subcarpeta i garanteix que roman estrictament sota requiredPrefix sense '..'.
func SanitizeSubfolder(folder, requiredPrefix, fallback string) string {
	req := strings.Trim(path.Clean(strings.ReplaceAll(strings.TrimSpace(requiredPrefix), "\\", "/")), "/")
	raw := strings.ReplaceAll(strings.TrimSpace(folder), "\\", "/")
	if raw == "" || strings.Contains(raw, "..") {
		return fallback
	}
	cleaned := strings.Trim(path.Clean("/"+raw), "/")
	if cleaned == req || strings.HasPrefix(cleaned, req+"/") {
		return cleaned
	}
	return fallback
}

// ValidateStorageKeyPrefix comprova que una clau R2 o ruta /api/uploads/ pertany a un dels prefixos permesos i no conté traversal.
func ValidateStorageKeyPrefix(r2Key, urlStr string, allowedPrefixes ...string) bool {
	if strings.Contains(r2Key, "..") || strings.Contains(r2Key, "\\") ||
		strings.Contains(urlStr, "..") || strings.Contains(urlStr, "\\") {
		return false
	}

	matchesPrefix := func(val string) bool {
		clean := strings.TrimLeft(path.Clean("/"+val), "/")
		for _, p := range allowedPrefixes {
			norm := strings.TrimLeft(path.Clean("/"+p), "/")
			if norm != "" && strings.HasPrefix(clean, norm) {
				return true
			}
		}
		return false
	}

	trimmedKey := strings.TrimSpace(r2Key)
	if trimmedKey != "" {
		if !matchesPrefix(trimmedKey) {
			return false
		}
	}

	trimmedURL := strings.TrimSpace(urlStr)
	if strings.HasPrefix(trimmedURL, "/api/uploads/") {
		rel := strings.TrimPrefix(trimmedURL, "/api/uploads/")
		if !matchesPrefix(rel) {
			return false
		}
	}
	return true
}

// PublicURLHost retorna el host configurat per al bucket públic R2 (o cadena buida).
func (u *Uploader) PublicURLHost() string {
	if u == nil || strings.TrimSpace(u.publicURL) == "" {
		return ""
	}
	parsed, err := url.Parse(strings.TrimSpace(u.publicURL))
	if err != nil {
		return ""
	}
	return strings.ToLower(parsed.Host)
}

// UploadAssetR2 puja imatges o documents directament a R2 sense deixar còpia al disc local del VPS (amb fallback local en dev).
func (u *Uploader) UploadAssetR2(ctx context.Context, fileHeader *multipart.FileHeader, folder string) (r2Key string, finalURL string, err error) {
	cleanFolder, err := normalizeCleanFolder(folder)
	if err != nil {
		return "", "", err
	}
	if err := ValidateUploadedFilename(fileHeader.Filename); err != nil {
		return "", "", err
	}
	maxBytes := MaxUploadSizeForFolder(cleanFolder)
	if fileHeader.Size > maxBytes {
		return "", "", fmt.Errorf("%w (%d MB màx.)", ErrUploadTooLarge, formatMaxBytesMB(maxBytes))
	}

	file, err := fileHeader.Open()
	if err != nil {
		return "", "", fmt.Errorf("error obrint fitxer: %w", err)
	}
	defer file.Close()

	sniff, err := readUploadSniff(file)
	if err != nil {
		return "", "", err
	}
	safeContentType, err := ValidateUploadedContent(fileHeader.Filename, sniff)
	if err != nil {
		return "", "", err
	}
	bodyReader := rewindOrMultiReader(file, sniff)

	ext := filepath.Ext(fileHeader.Filename)
	newFilename := fmt.Sprintf("%d_%s%s", time.Now().UnixNano(), uuid.New().String(), ext)
	key := fmt.Sprintf("%s/%s", cleanFolder, newFilename)

	if u.useR2 && u.s3Client != nil {
		limited := io.LimitReader(bodyReader, maxBytes+1)
		var buf bytes.Buffer
		written, errCopy := io.Copy(&buf, limited)
		if errCopy != nil {
			return "", "", fmt.Errorf("error llegint fitxer: %w", errCopy)
		}
		if written > maxBytes {
			return "", "", fmt.Errorf("%w (%d MB màx.)", ErrUploadTooLarge, formatMaxBytesMB(maxBytes))
		}
		_, errPut := u.s3Client.PutObject(ctx, &s3.PutObjectInput{
			Bucket:      aws.String(u.bucketName),
			Key:         aws.String(key),
			Body:        bytes.NewReader(buf.Bytes()),
			ContentType: aws.String(safeContentType),
		})
		if errPut == nil {
			return key, u.PublicURLForKey(key), nil
		}
		log.Printf("Avis: Error pujant recurs d'Academia a R2 (%v), usant fallback local.", errPut)
		bodyReader = bytes.NewReader(buf.Bytes())
	}

	localFolder := filepath.Join("uploads", filepath.FromSlash(cleanFolder))
	if err := os.MkdirAll(localFolder, 0755); err != nil {
		return "", "", err
	}
	localPath := filepath.Join(localFolder, newFilename)
	out, err := os.Create(localPath)
	if err != nil {
		return "", "", err
	}
	written, errCopy := io.Copy(out, io.LimitReader(bodyReader, maxBytes+1))
	out.Close()
	if errCopy != nil {
		_ = os.Remove(localPath)
		return "", "", errCopy
	}
	if written > maxBytes {
		_ = os.Remove(localPath)
		return "", "", fmt.Errorf("%w (%d MB màx.)", ErrUploadTooLarge, formatMaxBytesMB(maxBytes))
	}
	localURL := fmt.Sprintf("/api/uploads/%s/%s", cleanFolder, newFilename)
	return "", localURL, nil
}

func (u *Uploader) UploadFile(ctx context.Context, fileHeader *multipart.FileHeader, folder string) (string, error) {
	cleanFolder, err := normalizeCleanFolder(folder)
	if err != nil {
		return "", err
	}
	if err := ValidateUploadedFilename(fileHeader.Filename); err != nil {
		return "", err
	}
	maxBytes := MaxUploadSizeForFolder(cleanFolder)
	if fileHeader.Size > maxBytes {
		return "", fmt.Errorf("%w (%d MB màx.)", ErrUploadTooLarge, formatMaxBytesMB(maxBytes))
	}

	file, err := fileHeader.Open()
	if err != nil {
		return "", fmt.Errorf("error obrint fitxer pujat: %w", err)
	}
	defer file.Close()

	sniff, err := readUploadSniff(file)
	if err != nil {
		return "", err
	}
	safeContentType, err := ValidateUploadedContent(fileHeader.Filename, sniff)
	if err != nil {
		return "", err
	}
	bodyReader := rewindOrMultiReader(file, sniff)

	ext := filepath.Ext(fileHeader.Filename)
	newFilename := fmt.Sprintf("%d_%s%s", time.Now().UnixNano(), uuid.New().String(), ext)
	key := fmt.Sprintf("%s/%s", cleanFolder, newFilename)

	// Desament local com a copia / fallback
	localFolder := filepath.Join("uploads", filepath.FromSlash(cleanFolder))
	if err := os.MkdirAll(localFolder, 0755); err != nil {
		return "", fmt.Errorf("error creant directori local: %w", err)
	}

	localPath := filepath.Join(localFolder, newFilename)
	out, err := os.Create(localPath)
	if err != nil {
		return "", fmt.Errorf("error creant fitxer local: %w", err)
	}

	written, errCopy := io.Copy(out, io.LimitReader(bodyReader, maxBytes+1))
	out.Close()
	if errCopy != nil {
		_ = os.Remove(localPath)
		return "", fmt.Errorf("error copiant fitxer localment: %w", errCopy)
	}
	if written > maxBytes {
		_ = os.Remove(localPath)
		return "", fmt.Errorf("%w (%d MB màx.)", ErrUploadTooLarge, formatMaxBytesMB(maxBytes))
	}

	localURL := fmt.Sprintf("/api/uploads/%s/%s", cleanFolder, newFilename)

	if !u.useR2 {
		return localURL, nil
	}

	uploadFile, errOpen := os.Open(localPath)
	if errOpen != nil {
		log.Printf("Avis: No s'ha pogut reobrir el fitxer local per R2 (%v). S'usa URL local: %s", errOpen, localURL)
		return localURL, nil
	}
	defer uploadFile.Close()

	// Pujada a Cloudflare R2
	_, err = u.s3Client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(u.bucketName),
		Key:         aws.String(key),
		Body:        uploadFile,
		ContentType: aws.String(safeContentType),
	})
	if err != nil {
		log.Printf("Avis: Error pujant a Cloudflare R2 (%v). Retornant URL local %s", err, localURL)
		return localURL, nil
	}

	// Un cop pujat correctament a R2, eliminem la còpia local redundant per evitar creixement infinit del volum
	_ = os.Remove(localPath)

	publicURLClean := strings.TrimSuffix(u.publicURL, "/")
	return fmt.Sprintf("%s/%s", publicURLClean, key), nil
}
