package uploader

import (
	"context"
	"fmt"
	"io"
	"io/fs"
	"log"
	"mime/multipart"
	"os"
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

	maxAge := int32(86400)
	_, err := u.s3Client.PutBucketCors(ctx, &s3.PutBucketCorsInput{
		Bucket: aws.String(u.bucketName),
		CORSConfiguration: &types.CORSConfiguration{
			CORSRules: []types.CORSRule{
				{
					AllowedOrigins: []string{"*"},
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

// UploadAssetR2 puja imatges o documents directament a R2 sense deixar còpia al disc local del VPS (amb fallback local en dev).
func (u *Uploader) UploadAssetR2(ctx context.Context, fileHeader *multipart.FileHeader, folder string) (r2Key string, finalURL string, err error) {
	file, err := fileHeader.Open()
	if err != nil {
		return "", "", fmt.Errorf("error obrint fitxer: %w", err)
	}
	defer file.Close()

	ext := filepath.Ext(fileHeader.Filename)
	newFilename := fmt.Sprintf("%d_%s%s", time.Now().UnixNano(), uuid.New().String(), ext)
	key := fmt.Sprintf("%s/%s", strings.Trim(folder, "/"), newFilename)

	if u.useR2 && u.s3Client != nil {
		_, errPut := u.s3Client.PutObject(ctx, &s3.PutObjectInput{
			Bucket:      aws.String(u.bucketName),
			Key:         aws.String(key),
			Body:        file,
			ContentType: aws.String(fileHeader.Header.Get("Content-Type")),
		})
		if errPut == nil {
			return key, u.PublicURLForKey(key), nil
		}
		log.Printf("Avis: Error pujant recurs d'Academia a R2 (%v), usant fallback local.", errPut)
		if seeker, ok := file.(io.Seeker); ok {
			_, _ = seeker.Seek(0, io.SeekStart)
		}
	}

	localFolder := filepath.Join("uploads", folder)
	if err := os.MkdirAll(localFolder, 0755); err != nil {
		return "", "", err
	}
	localPath := filepath.Join(localFolder, newFilename)
	out, err := os.Create(localPath)
	if err != nil {
		return "", "", err
	}
	defer out.Close()
	if _, err := io.Copy(out, file); err != nil {
		return "", "", err
	}
	localURL := fmt.Sprintf("/api/uploads/%s/%s", folder, newFilename)
	return "", localURL, nil
}

func (u *Uploader) UploadFile(ctx context.Context, fileHeader *multipart.FileHeader, folder string) (string, error) {
	file, err := fileHeader.Open()
	if err != nil {
		return "", fmt.Errorf("error obrint fitxer pujat: %w", err)
	}
	defer file.Close()

	ext := filepath.Ext(fileHeader.Filename)
	newFilename := fmt.Sprintf("%d_%s%s", time.Now().UnixNano(), uuid.New().String(), ext)
	key := fmt.Sprintf("%s/%s", folder, newFilename)

	// Desament local com a copia / fallback
	localFolder := filepath.Join("uploads", folder)
	if err := os.MkdirAll(localFolder, 0755); err != nil {
		return "", fmt.Errorf("error creant directori local: %w", err)
	}

	localPath := filepath.Join(localFolder, newFilename)
	out, err := os.Create(localPath)
	if err != nil {
		return "", fmt.Errorf("error creant fitxer local: %w", err)
	}

	if _, err := io.Copy(out, file); err != nil {
		out.Close()
		return "", fmt.Errorf("error copiant fitxer localment: %w", err)
	}
	out.Close()

	localURL := fmt.Sprintf("/api/uploads/%s/%s", folder, newFilename)

	if !u.useR2 {
		return localURL, nil
	}

	// Reposicionar el punter del fitxer per a la pujada a R2
	if seeker, ok := file.(io.Seeker); ok {
		if _, err := seeker.Seek(0, io.SeekStart); err != nil {
			log.Printf("Avis: No s'ha pogut fer seek al fitxer per R2 (%v). S'usa URL local: %s", err, localURL)
			return localURL, nil
		}
	} else {
		// Reobrir fitxer si no admet Seek
		file.Close()
		reopened, err := fileHeader.Open()
		if err != nil {
			return localURL, nil
		}
		defer reopened.Close()
		file = reopened
	}

	// Pujada a Cloudflare R2
	_, err = u.s3Client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(u.bucketName),
		Key:         aws.String(key),
		Body:        file,
		ContentType: aws.String(fileHeader.Header.Get("Content-Type")),
	})
	if err != nil {
		log.Printf("Avis: Error pujant a Cloudflare R2 (%v). Retornant URL local %s", err, localURL)
		return localURL, nil
	}

	publicURLClean := strings.TrimSuffix(u.publicURL, "/")
	return fmt.Sprintf("%s/%s", publicURLClean, key), nil
}
