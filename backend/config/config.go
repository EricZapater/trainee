package config

import (
	"fmt"
	"log"
	"net/url"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	DBURL           string
	DBHost          string
	DBPort          string
	DBUser          string
	DBPass          string
	DBName          string
	JWTSecret       string
	Port            string
	Env             string
	DisableMail     bool
	DisableWebPush  bool
	DisableJobs     bool
	SMTPHost        string
	SMTPPort        string
	SMTPUser        string
	SMTPPass        string
	BrevoAPIKey     string
	FrontendURL     string
	VAPIDPublicKey  string
	VAPIDPrivateKey string
	VAPIDSubject    string
	LogFormat       string
	LogLevel        string
	MetricsToken    string
}

const defaultInsecureJWTSecret = "canvia_aquest_secret_en_produccio"

func (c *Config) Validate() error {
	if strings.EqualFold(strings.TrimSpace(c.Env), "production") {
		secret := strings.TrimSpace(c.JWTSecret)
		if secret == "" || secret == defaultInsecureJWTSecret || len(secret) < 32 {
			return fmt.Errorf("JWT_SECRET invàlid o massa curt per a producció (mínim 32 caràcters i diferent del valor per defecte)")
		}
	}
	return nil
}

func buildDatabaseURL() string {
	host := getEnv("DB_HOST", "")
	if host != "" {
		port := getEnv("DB_PORT", "5432")
		user := getEnv("DB_USER", "postgres")
		pass := getEnv("DB_PASS", "")
		if pass == "" {
			pass = getEnv("DB_PASSWORD", "")
		}
		name := getEnv("DB_NAME", "trainee")
		ssl := getEnv("DB_SSLMODE", "disable")

		var userInfo *url.Userinfo
		if pass != "" {
			userInfo = url.UserPassword(user, pass)
		} else {
			userInfo = url.User(user)
		}

		u := &url.URL{
			Scheme:   "postgres",
			User:     userInfo,
			Host:     fmt.Sprintf("%s:%s", host, port),
			Path:     name,
			RawQuery: fmt.Sprintf("sslmode=%s", ssl),
		}
		log.Printf("🔌 Connectant a PostgreSQL a %s:%s (bd: %s, usuari: %s)...", host, port, name, user)
		return u.String()
	}

	dbUrl := getEnv("DATABASE_URL", "")
	if dbUrl != "" {
		log.Println("🔌 Connectant a PostgreSQL mitjançant DATABASE_URL...")
		return dbUrl
	}

	rawUrl := getEnv("DB_URL", "")
	if rawUrl != "" {
		log.Println("🔌 Connectant a PostgreSQL mitjançant DB_URL...")
		return rawUrl
	}

	log.Println("🔌 Cap configuració trobada; utilitzant connexió per defecte localhost:5432...")
	return "postgres://user:password@localhost:5432/atletisme?sslmode=disable"
}

func Load() *Config {
	// Intentem carregar el fitxer .env (si no existeix, ignorem l'error per producció)
	_ = godotenv.Load()

	dbHost := getEnv("DB_HOST", "")
	dbPort := getEnv("DB_PORT", "5432")
	dbUser := getEnv("DB_USER", "postgres")
	dbPass := getEnv("DB_PASS", "")
	if dbPass == "" {
		dbPass = getEnv("DB_PASSWORD", "")
	}
	dbName := getEnv("DB_NAME", "trainee")
	dbUrl := buildDatabaseURL()

	envMode := strings.TrimSpace(getEnv("ENV", "development"))
	envLower := strings.ToLower(envMode)
	isPreOrStaging := envLower == "pre" || envLower == "staging"

	disableMail := parseEnvBool("DISABLE_MAIL", false) ||
		isPreOrStaging ||
		strings.EqualFold(strings.TrimSpace(getEnv("MAILING_ENABLED", "true")), "false")

	disableWebPush := disableMail || isPreOrStaging
	if parseEnvBool("ENABLE_WEBPUSH", false) {
		disableWebPush = false
	}
	if parseEnvBool("DISABLE_WEBPUSH", false) {
		disableWebPush = true
	}

	disableJobs := isPreOrStaging || parseEnvBool("DISABLE_JOBS", false)
	if parseEnvBool("ENABLE_JOBS", false) {
		disableJobs = false
	}

	smtpHost := getEnv("SMTP_HOST", "")
	smtpPort := getEnv("SMTP_PORT", "587")
	smtpUser := getEnv("SMTP_USER", "")
	smtpPass := getEnv("SMTP_PASS", "")
	brevoKey := getEnv("BREVO_API_KEY", "")

	if disableMail {
		smtpHost = ""
		smtpUser = ""
		brevoKey = ""
	}

	return &Config{
		DBURL:           dbUrl,
		DBHost:          dbHost,
		DBPort:          dbPort,
		DBUser:          dbUser,
		DBPass:          dbPass,
		DBName:          dbName,
		JWTSecret:       getEnv("JWT_SECRET", defaultInsecureJWTSecret),
		Port:            getEnv("PORT", "8080"),
		Env:             envMode,
		DisableMail:     disableMail,
		DisableWebPush:  disableWebPush,
		DisableJobs:     disableJobs,
		SMTPHost:        smtpHost,
		SMTPPort:        smtpPort,
		SMTPUser:        smtpUser,
		SMTPPass:        smtpPass,
		BrevoAPIKey:     brevoKey,
		FrontendURL:     getEnv("FRONTEND_URL", "https://trainee.entrenadortrail.es"),
		VAPIDPublicKey:  getEnv("VAPID_PUBLIC_KEY", ""),
		VAPIDPrivateKey: getEnv("VAPID_PRIVATE_KEY", ""),
		VAPIDSubject:    getEnv("VAPID_SUBJECT", "mailto:hola@trainee.cat"),
		LogFormat:       getEnv("LOG_FORMAT", "json"),
		LogLevel:        getEnv("LOG_LEVEL", "info"),
		MetricsToken:    getEnv("METRICS_TOKEN", ""),
	}
}

func parseEnvBool(key string, fallback bool) bool {
	val := strings.ToLower(strings.TrimSpace(os.Getenv(key)))
	switch val {
	case "1", "true", "yes", "on":
		return true
	case "0", "false", "no", "off":
		return false
	default:
		return fallback
	}
}

func getEnv(key, fallback string) string {
	val := os.Getenv(key)
	if val != "" {
		return val
	}
	return fallback
}
