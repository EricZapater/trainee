# TrainEE — Especificació Tècnica de Correccions i Xarxes de Seguretat

**Versió:** 3.18.0  
**Data:** 2026-12-25  
**Branca base:** `pre`  
**Abast:** `backend/` (Go + Gin + PostgreSQL), `frontend-pre/` (React 18 + TS + Vite), `frontend/` (Vue 3 + TS — mantingut segons Decisió C), `.github/workflows/`, Dockerfiles, Nginx i `scripts/`.  
**Estat global:** **Blocs 1, 2, 3 i Bloc 4 (Observabilitat + Resiliència Nginx/CD/Backups R2) completats (Waves 1–21)** · Waves 1–19 desplegades a `origin/pre` (`a6f8301`) · **Waves 20 i 21 llestes per desplegar:** `FinanceAdminPage` TanStack Query + `358 → 0` `<label>` sense associar + `labels.test.ts` + Nginx `resolver 127.0.0.11` + deploy immutable `sha-<short>` amb rollback automàtic post-`/health` + scripts/runbook de backups xifrats cap a Cloudflare R2 · `USER` no-root a Docker i retirada de `frontend/` (Vue) queden ajornats explícitament per decisió de producte.

---

## 1. Resum de Fases i Estat

| Bloc | Objectiu | Prioritat | Estat |
|---|---|---|:---:|
| **Bloc 1** | Xarxes de seguretat base, tancament d'exploits P0, cicle de vida/concurrència, fixes comptables puntuals, code splitting + XSS `frontend-pre`, hardening CI/CD/Docker/Nginx | **P0 / P1** | ✅ Implementat i verificat |
| **Bloc 2** | Transaccionalitat ERP (`dbtx` + `FOR UPDATE` + advisory locks), migració d'índexs `000066`, N+1, tancament d'IDORs, uploads privats, revocació JWT, anti-SSRF WebPush | **P0 / P1** | ✅ Implementat i verificat |
| **Wave 3** | Reset de contrasenya per token (`000067` + `/reset-password`), cookies `HttpOnly; SameSite=Lax` (dual-mode amb Bearer per Vue/API), `shopspring/decimal`, base i18n CA/ES/EN + `LanguageSwitcher`, `QueryClientProvider`, ESLint, Vitest (5 fitxers / 11 tests), `financeUtils.ts` | **P1 / P2** | ✅ Implementat i verificat |
| **Wave 4** | Shell + `Navbar` + 7 pàgines base traduïdes a CA/ES/EN, fix lint Wave 3 (`AuthContext`, `ForceChangePasswordModal`), revocació JWT persistent (`000068` `token_version` + cache 15 s) + índexs únics a `fin_avisos_cobrament_log`, 100% `rows.Err()` a `internal/store/` (0 pendents), propagació d'errors a `statistics.go`, helper `respondInternalError` (incl. 59 leaks `500` a `finances.go`) | **P1 / P2** | ✅ Implementat i verificat |
| **Wave 5** | `frontend-pre` i18n Wave 2: helper `getDateLocale` (+ test unitari), 6 seccions CA/ES/EN (`messages`, `feedback`, `wellness` + `modal`, `profile`, `announcements`, `calendar`), 6 pàgines + `WellnessDetailModal` traduïdes preservant enums de backend | **P2** | ✅ Implementat i verificat |
| **Wave 6** | `frontend-pre` i18n Wave 3: 7 seccions CA/ES/EN (`adminUsers`, `adminStorage`, `adminBillingSync`, `material`, `testsManager`, `statistics`, `publicForm`), 7 pàgines + `RowActionsMenu` + `FormChoiceField` traduïts preservant enums i tokens `Altres:` de backend | **P2** | ✅ Implementat i verificat |
| **Wave 7** | `frontend-pre` i18n Wave 4 (Formularis & Acadèmia): 7 seccions CA/ES/EN (`formTags`, `formsManager`, `formBuilder`, `formResponses`, `academiaCatalog`, `academiaLesson`, `academiaContent`), 5 pàgines + `FormTagsInput` + `AcademiaLessonContent` traduïts preservant tags/enums de backend | **P2** | ✅ Implementat i verificat |
| **Wave 8** | `frontend-pre` i18n Wave 5 (Club públic, llistats, detall i cotxes): 8 seccions CA/ES/EN (`clubCarpoolSelector`, `clubAlbum`, `clubGpx`, `clubExterns`, `clubSortidesList`, `clubCampsList`, `clubSortidaDetail`, `clubCarpool`), 5 pàgines + 3 components traduïts preservant enums de backend i `safeExternalUrl` | **P2** | ✅ Implementat i verificat |
| **Wave 9** | `frontend-pre` i18n Wave 6 (Camp detall, gestors Club i Acadèmia): 4 seccions CA/ES/EN (`clubCampDetail`, `clubSortidesManager`, `clubCampsManager`, `academiaManager`), 4 pàgines traduïdes preservant enums, `'SI'/'NO'`, `safeExternalUrl` i prefixos R2 | **P2** | ✅ Implementat i verificat |
| **Wave 10** | `frontend-pre` i18n Wave 7 (Coaching i equip): 5 seccions CA/ES/EN (`coachSubmissions`, `nutricio`, `teamRaces`, `teamPlanning`, `athletesManager`), 5 pàgines traduïdes preservant enums de backend, `DEACTIVATION_REASONS` canònics i `safeExternalUrl` | **P2** | ✅ Implementat i verificat |
| **Wave 11** | `frontend-pre` i18n Wave 8 final (ERP & lazy-load): lazy-load dinàmic de `ca.json`/`es.json`/`en.json` (`index` **768.11 kB → 414.11 kB**), `bankReconciliation` (`BankReconciliationTab`), `financeAdmin` (`FinanceAdminPage`: totes les pestanyes + 16 modals) preservant enums ERP, `getDateLocale` i `aria-label` | **P2** | ✅ Implementat i verificat |
| **Wave 12** | Optimització SQL backend & tancament `DB-01`: batching N+1 (`ListClubSortides`, `ListClubTrainingCamps`, `GetDynamicCashflowForecast`), substitució de tots els `::text = ANY` per `::uuid[]` (0 pendents), rangs sargables en lloc de `TO_CHAR(..., 'YYYY-MM')` a `WHERE`, bug dia-31 a `buildCashflowColumns`, `defer tx.Rollback` a `tancarLiquidacioSingleCoach` i tests unitaris nous | **P1** | ✅ Implementat i verificat |
| **Wave 13** | Neteja total d'ESLint a `frontend-pre` (`138` troballes → **0 errors, 0 warnings** a 48 fitxers): React Compiler rules (`set-state-in-effect`, `immutability`, `purity`, `refs`, `preserve-manual-memoization`), `exhaustive-deps`, `no-explicit-any`, `preserve-caught-error` (`ES2022.Error`), `no-useless-assignment`, `no-useless-escape`, `prefer-const`; `0` comentaris `eslint-disable` | **P2** | ✅ Implementat i verificat |
| **Wave 14** | Remats finals Bloc 2 & CI: gate ESLint (`--max-warnings=0`) a [ci.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/ci.yml), eliminació de `SyncAtletesToFinClients` dels 3 `GET` (alta automàtica a `CreateAtleta`), validació de *magic bytes* (`http.DetectContentType`) + límits de mida per categoria a [uploader.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/uploader/uploader.go) i tancament de les 41 fuites restants `500` (`err.Error()` + `fmt.Sprintf`) a `handlers/` via `respondInternalError`/`respondUploadError` | **P1** | ✅ Implementat i verificat |
| **Wave 15** | **Bloc 3 — Etapa 1 (`ARCH-01` + `FE-07`):** `golang-migrate` amb `database/pgx/v5` (retirat `lib/pq`), `jobs.WorkerPool` acotat + drenatge a shutdown (substituïdes 19 goroutines crues a `handlers/`), `store.Store` dividit en 10 interfícies de domini (`SystemLogsHandler`/`StatisticsHandler`/`ClubCarpoolHandler` acotats) i `DialogProvider` accessible (eliminats els 37 `window.confirm`/`alert` a 17 fitxers + 3 tests RTL) | **P2** | ✅ Implementat i verificat |
| **Wave 16** | **Bloc 3 — Etapa 2a (Descomposició `Navbar` + 6 pestanyes `FinanceAdminPage`):** configuració declarativa `src/config/navigation.ts` (+ 5 tests), `Navbar.tsx` reduït **1.301 → 464 LOC** (`index` **418.56 → 396.54 kB**), `getQuickDatePresetRange` a `financeUtils.ts` (+ 4 tests) i extracció de 6 pestanyes (`graella`, `resum`, `tresoreria`, `vendes`, `compres`, `despeses`) sota `src/features/finances/tabs/` (**7.603 → 5.901 LOC**) | **P2** | ✅ Implementat i verificat |
| **Wave 17** | **Bloc 3 — Etapa 2b (Descomposició completa de `FinanceAdminPage`):** tipus compartits `src/features/finances/types.ts`, extracció de `FinanceLiquidacioTab` + `FinanceConfigTab` (8 subpestanyes) i els **16 modals** en 3 mòduls (`FinanceOperationsModals`, `FinanceMastersModals`, `FinanceWorkflowModals`); `FinanceAdminPage.tsx` reduït **5.901 → 1.990 LOC** (**−73.8%** acumulat des de `7.603 LOC`) | **P2** | ✅ Implementat i verificat |
| **Wave 18** | **Bloc 3 — Etapa 2c (Descomposició `BankReconciliationTab` + `AcademiaManagerPage` + TanStack Query):** factory `src/lib/queryKeys.ts` (+ 3 tests), `reconciliationUtils.ts` (+ 4 tests), modals extrets de conciliació i acadèmia, adopció real de `useQuery`/`useMutation` + `invalidateQueries`; `BankReconciliationTab.tsx` **1.936 → 807 LOC** (**−58.3%**) i `AcademiaManagerPage.tsx` **1.681 → 456 LOC** (**−72.9%**) | **P2** | ✅ Desplegat a `pre` (`ce279d4`) |
| **Wave 19** | **Bloc 4 — SRE Observabilitat (`slog` JSON + `/metrics` dual):** paquet stdlib `backend/internal/observability/` (logger JSON estructurat amb `service`/`env`/`request_id`, middleware HTTP RED, `/metrics` i `/api/metrics` en format Prometheus `0.0.4` i `?format=json` / `Accept: application/json`, protecció `METRICS_TOKEN` constant-time o xarxa interna directa), mètriques `pgxpool` i `WorkerPool`, `uptime_seconds` a `/health` (+ tests unitaris) | **P2** | ✅ Desplegat a `pre` (`a6f8301`) |
| **Wave 20** | **Bloc 3 — Tancament `FE-07` (`FinanceAdminPage` TanStack Query + `a11y` `<label>` 100%):** `queryKeys.ts` estès (+ 5 claus parametritzades), 9 `useQuery` + `invalidateQueries` a `FinanceAdminPage.tsx` (eliminats `useEffect`/`useRef`/`load*`), **358 → 0 `<label>` sense associar** a 37 fitxers (`324` IDs únics, `0` duplicats, `0` orfes) i guardrail permanent `src/a11y/labels.test.ts` | **P2** | ✅ Implementat i verificat |
| **Wave 21** | **Bloc 4 — Resiliència SRE (Punts 1, 2 i 3):** `resolver 127.0.0.11` + `set $backend_upstream` a `frontend-pre/nginx.conf` i `frontend/nginx.conf`, tags immutables `sha-<short>` a `docker-compose*.yml` i `deploy.yml` amb healthcheck post-deploy i **rollback automàtic** a `.last_good_tag`, i scripts/runbook de backups xifrats de PostgreSQL cap a Cloudflare R2 (`scripts/backup_postgres_r2.sh`, `scripts/restore_postgres_r2.sh`, `docs/BACKUP_AND_RESTORE_R2.md`) | **P2** | ✅ Implementat i verificat |
| **Ajornat** | `USER` no-root a `backend/Dockerfile` i jubilació futura de `frontend/` (Vue) — fora d'abast de moment per decisió de producte | **P3** | ⏸️ Ajornat |

---

## 2. Arquitectura de Xarxes de Seguretat (Safety Nets)

Aquest inventari recull totes les barreres automàtiques i operatives que protegeixen el repositori contra regressions abans i durant l'execució.

### 2.1 Higiene del Toolchain Go
* **Problema resolt:** 6 scripts `package main` a l'arrel de `backend/` redeclaraven `main()` (trencant `go vet ./...` i `go test ./...`) i exposaven credencials de PostgreSQL hardcoded.
* **Fitxers eliminats:** `backend/check_all_users.go`, `backend/check_atletes.go`, `backend/check_users.go`, `backend/debug_db.go`, `backend/fix_migration.go`, `backend/force_migration.go`, `backend/main`, `backend/tmp_server`, `backend/trainee-server`, `backend/tmp/`, `backend/node_modules/`, `backend/package.json`, `backend/package-lock.json`, `backend/test_api.js`.
* **Protecció:** [backend/.gitignore](file:///Users/eric.zapater/Developer/trainee/backend/.gitignore) actualitzat per ignorar binaris (`main`, `tmp_server`, `trainee-server`, `server`), `tmp/`, `node_modules/`, `uploads/`, `scratch/` i `.env.*`.

### 2.2 Suite de Tests Backend amb Race Detector (`-race`)
Execució: `cd backend && go test -race -count=1 ./...`

| Fitxer de test | Funcions de test | Invariants protegits |
|---|---|---|
| [jwt_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/auth/jwt_test.go) | `TestGenerateAndValidateToken`, `TestGenerateMagicLinkToken`, `TestValidateTokenRejectsWrongSecretExpiredAndWrongAlg` | Signatura HS256, caducitat, secret incorrecte, rebuig d'algorisme no-HMAC (RS256), claim `rol="magic_link"` |
| [middleware_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/middleware_test.go) | `TestJWTAuthRejectsMagicLinkAndMalformedHeaders`, `TestOptionalJWTAuthIgnoresMagicLink`, `TestRequireAdministracio`, `TestCORSIncludesPUTAndSecurityHeaders`, `TestRateLimit` | `magic_link` mai autentica rutes protegides; `RequireAdministracio` exigeix `admin` o `entrenador` amb `Actiu && EsAdministracio`; CORS inclou `PUT`; capçaleres `nosniff`/`SAMEORIGIN`; límit 429 |
| [security_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/security_test.go) | `TestRegisterBlocksEntrenadorRole`, `TestPublicFormOGPreviewEscapesXSS`, `TestGetSystemLogsClampsPagination`, `TestDownloadFacturaPDFEnforcesAllowList` | Autoregistre públic `entrenador` retorna 403; escapat `<script>` a meta OG; `limit` acotat a `200` i `offset >= 0`; factura PDF amb allow-list per propietari/rol |
| [invoice_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/pdf/invoice_test.go) | `TestGenerateInvoiceHTMLUsesFrozenSnapshotsAndEmesaAt` | Prioritat de `EmissorSnapshot`/`ClientSnapshot` sobre `cfg` mutable; adreça client; data `EmesaAt` en `Europe/Madrid`; IVA decimal (`10.5%`); IRPF negatiu sense `--`; escapat HTML |
| [uploader_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/uploader/uploader_test.go) | `TestSanitizeSubfolder`, `TestValidateStorageKeyPrefix`, `TestValidateUploadedFilename` | Bloqueig de `../`, `\`, prefixos aliens (`finances/`), i extensions actives (`.html`, `.htm`, `.svg`, `.js`, `.mjs`, `.php`, `.sh`) |
| [system_logs_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/system_logs_test.go) | `TestMarshalLogDetails` | Errors en text pla o cometes s'embolcallen en JSON vàlid per `JSONB`; JSON vàlid es preserva; buits/`nil` passen com a `NULL` |
| [manager_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/manager_test.go) | `TestBuildCronExpression`, `TestJobManagerConcurrentReloads` | Construcció cron i recàrregues concurrents de `WeekGenerator`/`ReminderCron` sense data race |
| Tests preexistents | `internal/store` (`academia_test.go`, `finances_reconciliation_test.go`, `statistics_test.go`) i `internal/webpush` (`webpush_test.go`) | Checklist Acadèmia, fuzzy matching bancari, càlculs estadístics i criptografia Web Push RFC 8291/VAPID |

### 2.3 Integració Contínua (CI)
* **Fitxer:** [.github/workflows/ci.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/ci.yml)
* **Triggers:** `pull_request` i `push` a `main` i `pre`.
* **Jobs:**
  1. `backend-test`: `go vet ./...` → `go test -race -count=1 ./...` → `CGO_ENABLED=0 go build ./cmd/server`.
  2. `frontend-pre-build`: `npm ci --no-audit --no-fund` → `npm run build` (`tsc -b && vite build`).
  3. `frontend-pro-build`: fallback temporal `rm -f package-lock.json && npm install --registry=https://registry.npmjs.org/` → `npm run build` *(veure nota `DEVOPS-03`)*.

### 2.4 Higiene de Build i Contenidors
* Creats [backend/.dockerignore](file:///Users/eric.zapater/Developer/trainee/backend/.dockerignore), [frontend/.dockerignore](file:///Users/eric.zapater/Developer/trainee/frontend/.dockerignore) i [frontend-pre/.dockerignore](file:///Users/eric.zapater/Developer/trainee/frontend-pre/.dockerignore) excloent `.git`, `.env`, `.env.*`, `node_modules/`, `dist/`, `uploads/`, `tmp/`, `*_test.go` i binaris.
* `HEALTHCHECK` a [backend/Dockerfile](file:///Users/eric.zapater/Developer/trainee/backend/Dockerfile) contra `http://127.0.0.1:${PORT:-8080}/health`.

### 2.5 Guardrails de Runtime Backend i Frontend
* **Backend:** `Config.Validate()` *fail-closed* en producció, aïllament automàtic de Mail/WebPush/Jobs a `pre`/`staging`, `/health` i `/api/health` actius a tots els entorns, timeouts HTTP (`ReadHeaderTimeout: 10s`, `ReadTimeout: 30s`, `WriteTimeout: 60s`, `IdleTimeout: 120s`) i graceful shutdown (`SIGINT`/`SIGTERM`, 15s).
* **Frontend (`frontend-pre`):** [ErrorBoundary.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ErrorBoundary.tsx) envoltant totes les rutes + `Suspense` sobre `React.lazy`, `<RequireRole>` centralitzat a les 20 rutes privilegiades, neteja integral de `localStorage` en `401` (sense expulsar de rutes públiques) i revalidació silenciosa contra `/auth/me`.

---

## 3. Especificació Tècnica — Bloc 1 (Implementat i Verificat)

### 3.1 Seguretat i Auth (Backend)

| ID | Prio | Problema original | Especificació implementada | Fitxers |
|---|:---:|---|---|---|
| **SEC-01** | P0 | `POST /api/auth/register` acceptava `rol: "entrenador"` públicament i persistia l'usuari fora de tx abans de `ClaimEntrenador` | Rebuig immediat amb `403 Forbidden` si `req.Rol != "atleta"`. Rol forçat al servidor com a `"atleta"`. Missatge d'error de `CreateAtleta` sense `err.Error()`. Async goroutine amb `recover()` + timeout 15s | [auth.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/auth.go) |
| **SEC-02** | P0 | `RequireAdministracio` donava accés a tot `/api/finances/*` a qualsevol `entrenador`, ignorant `usuaris.es_administracio` | Si `rol == "admin"`, permet. Si `rol == "entrenador"`, consulta `s.GetUsuariByID` i exigeix `u != nil && u.Actiu && u.EsAdministracio`. També exigit `u.Actiu` a `RequireEditorAcademia` | [role.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/role.go) |
| **SEC-03** | P0 | `JWTAuth` i `OptionalJWTAuth` acceptaven tokens `magic_link` de 24 h com a Bearer tokens d'accés | `JWTAuth` retorna `401` si `claims.Rol == "magic_link"`; `OptionalJWTAuth` no omple context si `claims.Rol == "magic_link"` | [jwt.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/jwt.go) |
| **SEC-04** | P0 | Handlers utilitzaven deny-list `if rol == "atleta"` o `if/else if` sense default `403`, i `UpdateAtletaPausaFacturacio` llegia `c.Get("userID")` en lloc de `"user_id"` | Substituït per allow-list `if rol != "admin" && rol != "entrenador"` a `DownloadFacturaPDF` (+ truncat segur d'`id` i `sanitizeHeaderFilename` per `Content-Disposition`) i a `material.go` (3 mètodes). Afegit `else { 403 }` a `competicions.go` i `tests.go`. Corregit `c.GetString("user_id")` | [finances.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/finances.go), [material.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/material.go), [competicions.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/competicions.go), [tests.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/tests.go) |
| **SEC-05** | P1 | `Login` comprovava `!user.Actiu` (403) abans de `bcrypt`, revelant comptes desactivats; `RecoverPassword` sense rate limit | `bcrypt.CompareHashAndPassword` executat **abans** de `!user.Actiu`. `recover()` a goroutine de `RecoverPassword` | [auth.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/auth.go) |
| **SEC-06** | P1 | Sense rate limiting, sense capçaleres HTTP de seguretat, i CORS ometia `PUT` | Nou middleware `SecurityHeaders()` (registrat abans de `CORS()`) i `RateLimit(max, window)` amb neteja periòdica de memòria (`20/min` a login/register/magic-login, `3/15min` a recover-password). Afegit `PUT` a `Access-Control-Allow-Methods` | [security.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/security.go), [cors.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/cors.go), [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go) |
| **SEC-07** | P1 | `PublicFormOGPreview` interpolava `f.Titol`/`descripcio` sense escapat HTML; fallbacks hardcoded a `pre.trainee.ericzapater.cat` | Escapat amb `html.EscapeString` a totes les interpolacions OG; fallbacks actualitzats a `https://trainee.entrenadortrail.es` | [forms.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/forms.go), [club_training_camps.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/club_training_camps.go) |
| **SEC-08** | P0 | Path traversal a `folder`, uploads `.html`/`.svg`/`.js`, i esborrat/lectura arbitrària d'objectes R2 | Nous helpers `SanitizeSubfolder`, `ValidateStorageKeyPrefix`, `ValidateUploadedFilename` i `PublicURLHost()` aplicats a `UploadAssetR2`, `UploadFile`, `academia.go`, `club_sortides.go`, `club_training_camps.go` i `team_competitions.go` | [uploader.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/uploader/uploader.go), [academia.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/academia.go), [club_sortides.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/club_sortides.go), [club_training_camps.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/club_training_camps.go), [team_competitions.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/team_competitions.go) |
| **SEC-09** | P1 | Proxies GPX feien `http.Get(gpxURL)` sense restriccions (SSRF) | Nou helper `fetchAllowedGPX`: només permet `http`/`https` cap al host exacte de `R2_PUBLIC_URL`, timeout 10s, `CheckRedirect` bloquejat (`http.ErrUseLastResponse`) | [gpx_proxy.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/gpx_proxy.go) |
| **SEC-10** | P1 | SMTP amb `InsecureSkipVerify: true`, CRLF header injection, sense timeouts, `magicToken` en clar a `LogMailer`, i Brevo `http.Client{}` infinit | `MinVersion: tls.VersionTLS12` (sense `InsecureSkipVerify`), `sanitizeEmailHeader` (`\r`/`\n`), `net.Dialer{Timeout: 10s}` + `SetDeadline(30s)`, `[REDACTED]` a `LogMailer.SendReminder`, `Timeout: 10s` a Brevo | [mailer.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/mailer/mailer.go), [service.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/brevo/service.go) |

### 3.2 Operació, Concurrència i Observabilitat

| ID | Prio | Problema original | Especificació implementada | Fitxers |
|---|:---:|---|---|---|
| **OPS-01** | P0 | `JWT_SECRET` per defecte insegur en prod; booleans `ENV`/`DISABLE_MAIL` sensibles a majúscules; `WebPush` i crons actius a PRE | `Config.Validate()` exigeix `JWT_SECRET >= 32` chars i diferent del default en `production`. `parseEnvBool`. `DisableWebPush` i `DisableJobs` actius per defecte a `pre`/`staging` | [config.go](file:///Users/eric.zapater/Developer/trainee/backend/config/config.go), [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go) |
| **OPS-02** | P0 | `runMigrations` feia `m.Force(v-1)` automàticament en BD *dirty* i no tancava `m` | Afegit `defer m.Close()`. Eliminat tot auto-`m.Force`: retorna error explícit perquè l'operador resolgui `schema_migrations` manualment | [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go) |
| **OPS-03** | P0 | `/health` desactivat a producció; `r.Run(addr)` sense timeouts ni graceful shutdown | `/health` i `/api/health` actius sempre (`200 ok/connected` o `503 degraded/disconnected`, sense `err.Error()`). `http.Server` amb timeouts i `signal.NotifyContext(SIGINT, SIGTERM)` → `srv.Shutdown(15s)` → `jm.Stop()` | [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go) |
| **OPS-04** | P1 | Data race a `JobManager` (`weekEntryID`/`reminderEntryID`), sense `Recover`/`SkipIfStillRunning`, `Stop()` no esperava | Protegit amb `sync.Mutex` + flag `started`, `cron.WithChain(cron.Recover(...), cron.SkipIfStillRunning(...))`, i `<-ctx.Done()` a `Stop()` | [manager.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/manager.go) |
| **OPS-05** | P1 | `system_logs.detalls` (`JSONB`) fallava amb `22P02` en errors de cron; `limit`/`offset` sense límit | `marshalLogDetails` valida JSON o embolcalla com `{"detail": "..."}`, i logueja fallades d'inserció. `GetSystemLogs` acota `limit` a `[1, 200]` i `offset >= 0` | [store/system_logs.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/system_logs.go), [handlers/system_logs.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/system_logs.go) |

### 3.3 Integritat Financera i Comptable (Fixes Quirúrgics)

| ID | Prio | Problema original | Especificació implementada | Fitxers |
|---|:---:|---|---|---|
| **FIN-01** | P0 | PDF/HTML de factura ignorava `EmissorSnapshot`/`ClientSnapshot`, usava `time.Now()`, truncava IVA decimal (`%.0f%%`) i mostrava `--XX.XX €` en abonaments IRPF | Quan `EstatDocument == "emesa"`, parseja i prioritza snapshots congelats (inclòs `nom_comercial` i adreça client), usa `EmesaAt` en `Europe/Madrid`, `formatPct` sense truncar decimals, i `fmt.Sprintf("%.2f €", -f.IrpfImport)` | [invoice.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/pdf/invoice.go) |
| **FIN-02** | P0 | `EmetreFinFacturaVenda` ignorava errors de lectura dins `tx` (risc `25P02` / snapshot `{}`) | Comprova errors a les dues queries de snapshot (ignora només `pgx.ErrNoRows`) | [finances_operations.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_operations.go) |
| **FIN-03** | P0 | `CrearAbonamentFacturaVenda`: abonaments totals recalculaven IVA (`-99,99 €` en factura de `100,00 €`), sense control de duplicats, `origenID[:8]` insegur, i error de compensació ignorat | Guarda `SELECT EXISTS` contra abonament total duplicat; si `esTotal`, nega exactament `Base/Iva/Irpf/Total`; truncat segur d'`origNum`; comprovació d'error a l'`UPDATE` de compensació | [finances_operations.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_operations.go) |
| **FIN-04** | P0 | `FacturarClubCampInscripcio` pre-dividia el PVP abans de `CreateFinFacturaVenda`, causant `99,99 €` en lloc de `100,00 €` | Passa `TotalPvp` quan l'import ve de `req.ImportTotal`, `camp.PreuFinal` o `artPreuFinal` (aprofitant `computeVendaAmounts`, que fa `iva = pvp - base`) | [club_training_camps.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/club_training_camps.go) |
| **FIN-05** | P1 | `GetGraellaMes`/`EmetreGraella` saltaven quotes mensuals si l'atleta tenia un Training Camp; `GetDynamicCashflowForecast` ignorava `data_tall_saldo`; P&L descartava `__general__` | Filtrada la comprovació `ja_emesa` per `training_camp_id IS NULL AND (article_id IS NULL OR article_id = ...)`. `GetDynamicCashflowForecast` filtra per `COALESCE(data_conciliacio, data_emissio/data_devengo) >= data_tall_saldo`. `GetFinInformeResultats` afegeix `__general__` a `PerUnitatNegoci` | [finances_recurring.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_recurring.go), [finances_operations.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_operations.go) |
| **FIN-06** | P1 | Hash sintètic CSV BBVA incloïa `rowOrder`, duplicant moviments en extractes amb dates solapades | Eliminat `rowOrder`; substituït per comptador d'ocurrències (`seenSyntheticKeys[baseKey]`) dins la mateixa importació | [finances_reconciliation.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_reconciliation.go) |

### 3.4 Frontend (`frontend-pre` — React)

| ID | Prio | Problema original | Especificació implementada | Fitxers |
|---|:---:|---|---|---|
| **FE-01** | P0 | Zero code splitting (1 chunk d'1,65 MB); zero `ErrorBoundary` | Totes les 41 pàgines convertides a `React.lazy` + `Suspense` (110 chunks, entry **321 KB** / **95,1 KB gz**). Envoltat amb `ErrorBoundary` | [App.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/App.tsx), [ErrorBoundary.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ErrorBoundary.tsx) |
| **FE-02** | P0 | 13/20 rutes admin/coach/finances sense guarda de rol; `/login` accessible amb sessió activa | Component `<RequireRole>` aplicat a totes les 20 rutes privilegiades (`admin`, `coach`, `finance`, `academiaEdit`, `statistics`) i `GuestOnlyLoginRoute` a `/login` | [App.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/App.tsx) |
| **FE-03** | P1 | En 401 deixava orfe `admin_token`/`admin_user` i expulsava de rutes públiques; `AuthContext` no revalidava `/auth/me` ni alineava `hasFinanceAccess` | `client.ts` neteja totes les claus d'auth, respecta `isPublicAppRoute` i evita redireccions múltiples. `AuthContext` revalida `/auth/me`, fixa `hasFinanceAccess = isAdmin || (rol==='entrenador' && es_administracio)` i memoïtza el context | [client.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/client.ts), [AuthContext.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/context/AuthContext.tsx) |
| **FE-04** | P0 | XSS same-origin via `iframe srcDoc` sense `sandbox`, `win.document.write` a `openFacturaDocument` i fuga de Blob URL | Afegit `sandbox=""` a l'`iframe` de preview de correu. `openFacturaDocument` ara crea un `Blob` HTML, l'obre amb `rel="noopener noreferrer"` i el revoca als 60s | [FinanceAdminPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FinanceAdminPage.tsx#L7431), [api/finances.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/finances.ts#L818) |
| **FE-05** | P0 | URLs dinàmiques (`javascript:`) a `href` sense validar | Nou helper `safeExternalUrl` (`http:`, `https:`, `mailto:`, `tel:`) + `rel="noopener noreferrer"` aplicat a 9 components/pàgines (`AnuncisPage`, `ClubSortidaDetailPage`, `ClubTrainingCampDetailPage`, `ClubGpxMapAndProfile`, `RowActionsMenu`, `TeamRacesPage`, `TeamPlanningPage`, `ClubHoffmanAlbum`, `AcademiaLessonContent`) | [url.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/utils/url.ts) |
| **FE-06** | P1 | CDN `@tabler/icons-webfont@latest` sense SRI; `sw.js` sense validació d'origen ni cadena `navigate().then(focus)` | Eliminat el `<link>` de Tabler. `sw.js` valida `origin === self.location.origin` (fallback `/missatges`) i encadena `client.navigate().then(focus)` | [index.html](file:///Users/eric.zapater/Developer/trainee/frontend-pre/index.html), [sw.js](file:///Users/eric.zapater/Developer/trainee/frontend-pre/public/sw.js) |

### 3.5 DevOps, Docker i Nginx

| ID | Prio | Problema original | Especificació implementada | Fitxers |
|---|:---:|---|---|---|
| **DEVOPS-01** | P0 | Zero CI en PRs | Nou workflow de CI amb `go vet`, `go test -race`, `go build` i builds de frontends | [ci.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/ci.yml) |
| **DEVOPS-02** | P0 | `deploy-pro` sense `set -e` i amb `docker image prune -af`; PRE reportava `"environment": "production"` a RawCraft; interpolació shell | `set -euo pipefail` i `trap docker logout` a PRE i PRO; `docker image prune -f --filter "until=168h"`; PRE envia `"environment": "pre"`; payload JSON generat amb `jq -n --arg` via `env:` | [deploy.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/deploy.yml) |
| **DEVOPS-03** | P1 | Base images flotants, `gcc musl-dev` inútil, sense `HEALTHCHECK`, `npm install` a `frontend-pre` | `golang:1.25-alpine` + `alpine:3.21` + `-trimpath -ldflags="-s -w"` + `HEALTHCHECK`. `nginx:1.27-alpine` a ambdós frontends. `npm ci` a `frontend-pre`. *(Nota: `frontend/Dockerfile` manté temporalment `rm -f package-lock.json` perquè el lockfile de Vue conté 145 URLs privades d'`inditex.jfrog.io`)* | [backend/Dockerfile](file:///Users/eric.zapater/Developer/trainee/backend/Dockerfile), [frontend-pre/Dockerfile](file:///Users/eric.zapater/Developer/trainee/frontend-pre/Dockerfile), [frontend/Dockerfile](file:///Users/eric.zapater/Developer/trainee/frontend/Dockerfile) |
| **DEVOPS-04** | P1 | Nginx sense capçaleres de seguretat, sense `no-cache` a PRO `index.html`, `/logo.png` cachejat 6 mesos, sense `X-Forwarded-*` | `server_tokens off`, `gzip_vary on`, `no-cache` a `index.html` i `sw.js`/`manifest`, `immutable` només sota `^~ /assets/`, capçaleres `nosniff`/`SAMEORIGIN`/`Referrer-Policy` repetides a cada `location`, `X-Real-IP`/`X-Forwarded-For`/`X-Forwarded-Proto` i `proxy_read_timeout 180s` | [frontend/nginx.conf](file:///Users/eric.zapater/Developer/trainee/frontend/nginx.conf), [frontend-pre/nginx.conf](file:///Users/eric.zapater/Developer/trainee/frontend-pre/nginx.conf) |

---

## 4. Especificació Tècnica — Blocs 2, 3 i 4 (Roadmap Pendent)

### Bloc 2 — Integritat Transaccional, BD i Seguretat Restant (P0 / P1)

#### `TX-01` — Transaccionalitat i Locks als 8 Fluxos ERP Crítics (P0)
* **Objectiu:** Garantir atomicitat i eliminar condicions de cursa (doble facturació, doble cobrament, doble conciliació i `25P02`).
* **Disseny tècnic:**
  * Introduir una interfície `DBTX` (`Exec`, `Query`, `QueryRow`) satisfeta per `*pgxpool.Pool` i `pgx.Tx`, amb helper `withTx(ctx, pool, fn)`.
  * Embolcallar en transacció + `SELECT ... FOR UPDATE` sobre l'agregat arrel:
    1. `ConciliarFinMovimentBancari` (`finances_reconciliation.go:1015-1567`) — lock a `fin_moviments_bancaris`.
    2. `DesferConciliacioFinMovimentBancari` (`finances_reconciliation.go:1700-1774`) — eliminar tots els `_, _ =` i revertir en una única `tx`.
    3. `ConciliarFinFacturaVenda` (`finances_operations.go:551-584`) — lock a `fin_factures_venda`.
    4. `CreateFinFacturaCobrament` / `DeleteFinFacturaCobrament` (`finances_phase2.go:77-221`) — lock a `fin_factures_venda` i eliminar clamp silenciós.
    5. `EmetreGraella` (`finances_recurring.go:447-539`) — lock o índex únic parcial `(client_id, article_id, periode_inici)` per quotes recurrents.
    6. `GenerateDraftsFromSubscripcions` (`finances_masters.go:718-791`) — llegir dins `tx` amb `FOR UPDATE SKIP LOCKED`.
    7. `FacturarClubCampInscripcio` (`club_training_camps.go:1580-1723`) — lock a `club_training_camp_inscripcions`.
    8. `CrearAbonamentFacturaVenda` (`finances_operations.go:606-690`) i `TancarFinLiquidacioEntrenador` (`finances_phase2.go:1251-1437`) — eliminar tots els `_, _ = tx.Exec(...)` i lecturas fora de tx.
* **Criteris d'acceptació:** Dues peticions concurrents a qualsevol dels 8 endpoints no produeixen mai duplicats ni estats parcials; cap `tx.Exec` o `tx.QueryRow` ignora errors. Tests d'integració concurrents contra Postgres efímer.

#### `DB-01` — Migració `000066_performance_and_integrity_indexes` + N+1 (P1)
* **Índexs a crear en una sola migració:**
  ```sql
  CREATE INDEX IF NOT EXISTS idx_club_training_camps_article_created
      ON club_training_camps(article_id, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_form_questions_form_id ON form_questions(form_id);
  CREATE INDEX IF NOT EXISTS idx_form_responses_form_id ON form_responses(form_id);
  CREATE INDEX IF NOT EXISTS idx_form_answers_response_id ON form_answers(response_id);
  CREATE INDEX IF NOT EXISTS idx_form_answers_question_id ON form_answers(question_id);

  CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_estats
      ON fin_factures_venda(estat_document, estat_cobrament);
  CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_entrenador ON fin_factures_venda(entrenador_id);
  CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_article ON fin_factures_venda(article_id);
  CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_subscripcio ON fin_factures_venda(subscripcio_id);
  CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_fita ON fin_factures_venda(fita_camp_id);

  CREATE INDEX IF NOT EXISTS idx_fin_compres_proveidor ON fin_compres(proveidor_id);
  CREATE INDEX IF NOT EXISTS idx_fin_compres_entrenador ON fin_compres(entrenador_id);
  CREATE INDEX IF NOT EXISTS idx_fin_compres_estat ON fin_compres(estat_pagament);
  CREATE INDEX IF NOT EXISTS idx_fin_compres_liquidacio ON fin_compres(liquidacio_id);
  CREATE INDEX IF NOT EXISTS idx_fin_despeses_entrenador ON fin_despeses(entrenador_id);
  CREATE INDEX IF NOT EXISTS idx_fin_despeses_estat ON fin_despeses(estat_pagament);

  CREATE INDEX IF NOT EXISTS idx_fin_plans_camp_fites_pla ON fin_plans_camp_fites(pla_camp_id);
  CREATE INDEX IF NOT EXISTS idx_fin_plans_camp_fites_factura ON fin_plans_camp_fites(factura_id);
  CREATE INDEX IF NOT EXISTS idx_fin_plans_camp_fites_data ON fin_plans_camp_fites(data_prevista);

  CREATE INDEX IF NOT EXISTS idx_fin_subscripcions_client ON fin_subscripcions(client_id);
  CREATE INDEX IF NOT EXISTS idx_fin_subscripcions_activa_propera
      ON fin_subscripcions(activa, propera_data_facturacio);

  CREATE INDEX IF NOT EXISTS idx_academia_visites_usuari ON academia_visites_llico(usuari_id);
  CREATE INDEX IF NOT EXISTS idx_academia_progres_usuari ON academia_progres_videos(usuari_id);
  CREATE INDEX IF NOT EXISTS idx_user_status_history_accio_created
      ON user_status_history(accio, created_at DESC);
  ```
* **Reescriptures de queries:**
  * Substituir `TO_CHAR(col, 'YYYY-MM') = $1` per `col >= $1::date AND col < ($1::date + INTERVAL '1 month')`.
  * Substituir `form_id::text = ANY($1)` / `response_id::text = ANY($1)` per `$1::uuid[]`.
  * Retornar la fila creada/actualitzada amb `GetFinCompraByID`/`GetFinDespesaByID` (en lloc de `List*` complet).
  * Eliminar N+1 a `ListClubTrainingCamps`, `ListClubSortides` i `GetDynamicCashflowForecast` (usar `ANY($1::uuid[])` / `GROUP BY date_trunc('month', ...)`).
  * Moure `SyncAtletesToFinClients` fora dels endpoints `GET` cap a un job o endpoint explícit.
  * Afegir restricció `UNIQUE` parcial a `fin_avisos_cobrament_log` per idempotència dels recordatoris de cobrament.

#### `SEC-11` — Tancament d'IDORs i BOLA (P1)
* **Nutrició (Atleta → Atleta i Coach → Coach):** `GetNutricioPlanDetails`, `AddNutricioFeedback`, i CRUD d'entrenador (`nutricio.go`) han de validar propietat del pla/revisió/atleta.
* **Coach → Coach:** `Get/UpdateAtletaEconomica`, `UpdateAtletaPausaFacturacio` (`finances.go`), `ToggleAtletaAbsent` (`entrenador.go`) i `UpdateWeek` (`weeks.go` amb `AND entrenador_id = $2`).
* **Inscripcions públiques de Club:** `UpsertClubInscripcioExternaByToken` (`club_sortides.go`) i `UpsertClubCampInscripcioExternaByToken` (`club_training_camps.go`) no han de sobreescriure ni retornar `manage_token` basant-se només en `email`; exigir `manage_token` vàlid per editar, pujar o esborrar fotos (`VerifyClubExternUploadAuth`).

#### `SEC-12` — Protecció d'Uploads Sensibles i R2 (P1)
* Retirar `finances/` (i formularis mèdics) del mount públic `r.Static("/api/uploads", "./uploads")` i servir-los exclusivament per endpoints autenticats (o presigned GET curt des d'un bucket privat).
* Restringir R2 CORS `AllowedOrigins` als dominis del frontend (en lloc de `["*"]`).
* Afegir validació per magic bytes (`http.DetectContentType`) i límits de mida per categoria a `Uploader`, i eliminar còpies locals redundants quan R2 respon OK.

#### `SEC-13` — `RecoverPassword` per Token, Revocació JWT i SSRF WebPush (P1)
* **Password reset:** crear taula `password_reset_tokens` (hash SHA-256, caducitat 15–30 min, `used_at`), endpoint `POST /api/auth/reset-password` i pàgina `/reset-password` a `frontend-pre`. Deixar de sobreescriure `password_hash` directament a `RecoverPassword`.
* **Revocació JWT:** afegir `token_version INT` a `usuaris` (incrementada en canvi de contrasenya/baixa) i validar `actiu && token_version` a `JWTAuth` amb cache en memòria de TTL curt (15–30 s).
* **SSRF WebPush:** a `webpush.SendToSubscription`, restringir a `https://` i bloquejar IPs privades/loopback/link-local mitjançant `net.Dialer.Control`, desactivant redirects i sense retornar el body de l'upstream a l'error HTTP.

#### `REL-01` — Errors Silenciosos, `rows.Err()`, `pgxpool` i Advisory Locks (P1)
* Afegir `if err := rows.Err(); err != nil { return ..., err }` als ~88 bucles pendents (18 fitxers d'`store`).
* Propagar errors de BD a `statistics.go` (actualment retorna HTTP 200 amb zeros) i `finances_reconciliation.go`.
* Centralitzar un helper `respondError(c, err)` per no exposar `err.Error()` (352 ocurrències actuals) a les respostes JSON; registrar el detall intern amb request ID.
* Configurar `pgxpool.ParseConfig` (`MaxConns`, `MinConns`, `MaxConnLifetime`, `HealthCheckPeriod`) i tancar `pool` si `Ping` falla.
* Afegir `pg_try_advisory_lock` als crons i corregir la zona horària a `reminder_generator.go` (`Europe/Madrid`).

---

### Bloc 3 — Exactitud Monetària, Arquitectura i Refactor Frontend (P2)

* **`FIN-07` (Exactitud monetària):** migrar imports monetaris de `float64` (`::float8`) a `int64` (cèntims) o `shopspring/decimal` amb `pgtype.Numeric`; aplicar algorisme de resta major per a repartiments `%` d'entrenadors.
* **`ARCH-01` (Modularització backend):**
  * Treure la *God Interface* `store.Store` (305 mètodes) cap a interfícies estretes per domini (seguint el patró `webpush.StoreDeps`), amb capa `internal/service/` que posseeixi transaccions i regles de negoci.
  * Introduir worker pool acotat (o outbox transaccional) per correus, Brevo i WebPush amb espera en graceful shutdown.
  * Migrar `golang-migrate` a `database/pgx/v5` (retirant `lib/pq`) i executar `go mod tidy` per corregir les 6 dependències directes marcades `// indirect`.
* **`FE-07` (Refactor i qualitat `frontend-pre`):**
  * Adoptar **TanStack Query** (`@tanstack/react-query`) per caching, deduplicació, invalidació i cancel·lació automàtica (`signal`).
  * Descomposar:
    * `FinanceAdminPage.tsx` (7.531 LOC, 103 `useState`) → `src/features/finances/` (1 component per pestanya + modals amb estat propi).
    * `BankReconciliationTab.tsx` (1.911 LOC, 57 `useState`) → dropzone, taula, modal àlies i subformularis per mode.
    * `Navbar.tsx` (1.285 LOC) → esquema declaratiu `src/config/navigation.ts` (~250 LOC).
    * `AcademiaManagerPage.tsx` (1.654 LOC) → llista, editor modal, categories i analítiques.
  * Pausar polling (`MissatgesPage`, `Navbar`) quan `document.visibilityState === 'hidden'`, afegir debounce a la cerca d'usuaris i evitar race conditions a `openConversa`.
  * Afegir ESLint (`@typescript-eslint`, `react-hooks`, `jsx-a11y`) + Prettier + Vitest; substituir els 165 `catch (err: any)` per `unknown`; crear `<Dialog>` accessible (substituint modals artesanals i 39 `window.confirm`/`alert`) i associar `htmlFor`/`id` als 363 `<label>` orfes.

---

### Bloc 4 — Convergència de Plataforma i Maduresa SRE (P2 / P3)

* **`PLAT-01` (Retirada de `frontend/` Vue):**
  * Portar `428 CONSENT_REQUIRED` + `/legal-consent` (RGPD) a `frontend-pre`.
  * Decidir i completar suport multi-idioma (`react-i18next` reutilitzant `ca/es/en` o retirada formal).
  * Eliminar etiquetes `"PRE"` i pàgines òrfenes (`AthleteInvoicesPage.tsx`, `InformePage.tsx`), i donar de baixa `frontend/` (inclòs el lockfile privat).
* **`SRE-01` (Observabilitat, Desplegament i Backups):**
  * Migrar JWT de `localStorage` a cookies `HttpOnly; Secure; SameSite=Lax`.
  * Adoptar `log/slog` JSON + request ID + endpoint intern `/metrics` (Prometheus: RED, `pgxpool.Stat()`, crons).
  * Desplegar per tag immutable `sha-<short>` amb GitHub Environments (`pre`/`production`), secret scoping, pin d'accions per SHA/fingerprint SSH i rollback automàtic post-healthcheck.
  * Unificar `docker-compose.yml` i `docker-compose.pre.yml` (retirant serveis `-pre` duplicats, volum orfe `postgres_data` i `env_file: .env.frontend`), afegir límits `cpus`/`mem_limit`/`pids_limit`, rotació de logs (`max-size: 10m`, `max-file: 5`), `resolver 127.0.0.11` a Nginx, i `USER` no-root a backend (prèvia migració de permisos `chown` als volums `backend_uploads*`).
  * Automatitzar backups diaris xifrats (`pg_dump`) a R2/S3 amb proves periòdiques de restauració.

---

## 5. Checklist d'Accions Manuals Immediates (Operador / VPS)

Executar fora d'aquest sandbox abans del proper desplegament a producció:

1. **Rotar la contrasenya de PostgreSQL** (`ubuntu`) a tots els VPS (constava als 5 scripts eliminats i encara existeix a l'historial Git).
2. *(Opcional recomanat)* Purgar l'historial Git de credencials i binaris pesants amb `git filter-repo` i coordinar el re-clonat.
3. **Destrackejar les 2 mostres de `backend/uploads/`** (sense esborrar-les del disc):
   ```bash
   git rm --cached -r backend/uploads
   ```
4. **Verificar `JWT_SECRET` a producció** (`.env.backend`): ha de tenir **≥ 32 caràcters** i no ser el valor per defecte (`canvia_aquest_secret_en_produccio`), o el nou backend s'aturarà a l'arrencada.
5. **Revisar permisos `es_administracio` a `/admin`:** un cop desplegat `SEC-02`, només els usuaris `admin` o entrenadors amb `es_administracio = true` podran accedir a `/api/finances/*`.

---

## 6. Canvis Addicionals Aplicats (Blocs 2, 3 i Wave 3)

### 6.1 Bloc 2 — BD, Transaccionalitat, IDORs i Infra
* **BD i Cicle de vida (`DB-01`, `REL-01`):**
  * [postgres.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/postgres.go): `pgxpool.ParseConfig` (`MaxConns=25`, `MinConns=2`, `MaxConnLifetime=30m`, `MaxConnIdleTime=5m`, `HealthCheckPeriod=1m`), `pool.Close()` si `Ping` falla, interfície `dbtx`, `withAdvisoryLock` i `TryAdvisoryLockWork` sobre connexions dedicades.
  * Migració [000066_performance_and_integrity_indexes.up.sql](file:///Users/eric.zapater/Developer/trainee/backend/migrations/000066_performance_and_integrity_indexes.up.sql) / `.down.sql` amb els 24 índexs faltants (`club_training_camps`, `form_*`, `fin_*`, `academia_*`, `user_status_history`).
  * Eliminats els full-table scans a `Create/UpdateFinCompra` i `Create/UpdateFinDespesa` (`getFinCompraByID`, `getFinDespesaByID`).
  * [reminder_generator.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/reminder_generator.go) usa `Europe/Madrid`, i [manager.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/manager.go) executa els 3 crons protegits per advisory lock distribuït.
* **Transaccionalitat ERP (`TX-01`, `FIN-07`):**
  * `ConciliarFinFacturaVenda`, `DeleteFinFacturaVenda`, `Create/DeleteFinFacturaCobrament`, `DesferConciliacioFinMovimentBancari`, `Tancar/ReobrirFinLiquidacioEntrenador`, `GenerateDraftsFromSubscripcions` (`FOR UPDATE OF sb SKIP LOCKED`), `GenerateDraftFromCampFita` i `ApplyAdminBillingSync` ara gestionen transaccions, `FOR UPDATE` i comproven tots els errors SQL dins `tx`.
  * `ConciliarFinMovimentBancari`, `EmetreGraella` i `FacturarClubCampInscripcio` ara estan serialitzats amb `withAdvisoryLock`.
  * Afegit `allocateAmountsByPercent` (mètode de resta major en cèntims) amb test a [finances_math_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_math_test.go).
* **Seguretat addicional (`SEC-11`, `SEC-12`, `SEC-13`):**
  * IDORs tancats a [nutricio.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/nutricio.go), [finances.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/finances.go) (`canManageAthleteBilling`), [entrenador.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/entrenador.go) (`ToggleAtletaAbsent`), [weeks.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/weeks.go) (`UpdateWeek`), [club_sortides.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/club_sortides.go) (`PublicDeleteFoto` exigeix `manage_token`) i `UpsertClub*InscripcioExternaByToken` (no sobreescriu ni retorna `manage_token` només per email).
  * [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go): `/api/uploads/*filepath` protegeix `finances/` (JWT + `admin`/`es_administracio`), bloqueja llistat de directoris i afegeix `nosniff`.
  * [uploader.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/uploader/uploader.go): CORS R2 restringit a `ALLOWED_ORIGINS`/`FRONTEND_URL` i esborrat de còpia local redundant en pujar a R2.
  * [webpush.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/webpush/webpush.go): `ValidateEndpointURL` + `Dialer.Control` anti-SSRF (sense redirects, sense filtrar body upstream).
  * Nou [revocation.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/auth/revocation.go) + `RevokeUserTokensBefore` a canvi/reset de contrasenya i baixa d'atleta; nou `middleware.RequestID()` muntat primer a `main.go`.
* **Frontend (`PLAT-01`, `FE-07`) i Compose (`SRE-01`):**
  * Nou [LegalConsentPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/LegalConsentPage.tsx) + interceptor `428 CONSENT_REQUIRED` a [client.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/client.ts).
  * Polling amb `document.visibilityState`, prevenció de solapament/race conditions i debounce 250ms a [MissatgesPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/MissatgesPage.tsx) i [Navbar.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/Navbar.tsx).
  * [ConfirmModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ConfirmModal.tsx) accessible (`role="dialog"`, `aria-modal`, `aria-labelledby`, `Escape`, `aria-label="Tancar"`), nou [errors.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/utils/errors.ts), `@types/leaflet` mogut a `devDependencies`, i eliminades les pàgines òrfenes `AthleteInvoicesPage.tsx` i `InformePage.tsx`.
  * [docker-compose.yml](file:///Users/eric.zapater/Developer/trainee/docker-compose.yml) i [docker-compose.pre.yml](file:///Users/eric.zapater/Developer/trainee/docker-compose.pre.yml): eliminats `version`, serveis `-pre` duplicats, volum orfe `postgres_data` i `env_file: .env.frontend`; afegits `mem_limit`, `pids_limit` i rotació de logs (`10m × 5`).

### 6.2 Wave 3 — Decisions del Producte (Opció C + 1/2/3 OK)
* **Reset de contrasenya per token d'un sol ús (`000067`):**
  * Migració [000067_password_reset_tokens.up.sql](file:///Users/eric.zapater/Developer/trainee/backend/migrations/000067_password_reset_tokens.up.sql) / `.down.sql`.
  * [password_reset.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/password_reset.go): `CreatePasswordResetToken` (30 min, hash SHA-256) i `ConsumePasswordResetToken` (un sol ús, atòmic).
  * [password_reset_link.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/mailer/password_reset_link.go) + interfície a [mailer.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/mailer/mailer.go) (`SendPasswordResetLinkEmail`).
  * Endpoints a [auth.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/auth.go) i [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go): `RecoverPassword` ja no sobreescriu `password_hash` directament; nou `POST /api/auth/reset-password` (rate limit `10/15min`). Cobert per `TestResetPasswordWithTokenSingleUse` a [security_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/security_test.go).
  * Nova pàgina pública [ResetPasswordPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ResetPasswordPage.tsx) i flux de recuperació integrat a [LoginPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/LoginPage.tsx).
* **Cookies `HttpOnly; SameSite=Lax` (dual-mode compatible amb Vue/API):**
  * [cookie.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/auth/cookie.go): `SessionCookieName`, `AdminSessionCookieName`, `SetSessionCookie`, `ClearSessionCookie` i `ExtractRequestToken`.
  * [jwt.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/jwt.go) i `serveUpload` a [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go) accepten tant `Authorization: Bearer` com cookie `HttpOnly` (cobert per `TestJWTAuthSupportsHttpOnlyCookie` a [middleware_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/middleware_test.go)).
  * Nous endpoints `POST /api/auth/logout` i `POST /api/admin/restore-session` ([admin.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/admin.go) guarda i restaura la sessió d'admin a `trainee_admin_session`).
  * [client.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/client.ts) (`withCredentials: true`, sense JWT a `localStorage`, omet redirect 401 a `/auth/me`, `/auth/login`, `/auth/logout`, `/admin/restore-session`) i [AuthContext.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/context/AuthContext.tsx) (hidrata via `/auth/me`, neteja claus antigues de `localStorage`, `restoreAdminSession()` asíncron i flag d'impersonació a `sessionStorage`).
* **Exactitud monetària amb `shopspring/decimal`:**
  * Actualitzat `github.com/shopspring/decimal v1.6.0` a `backend/go.mod`.
  * `roundCurrency` a [finances_masters.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_masters.go) i `computeTaxAmountsDecimal` (emprat per `computeVendaAmounts` i `computeCompraAmounts`) a [finances_operations.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_operations.go).
  * Extret `calcReverseVat` a [financeUtils.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/financeUtils.ts) (importat a `FinanceAdminPage.tsx`).
* **i18n CA / ES / EN (base implementada — *frontend/ Vue conservat*):**
  * Instal·lats `i18next` i `react-i18next`; creats [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json), [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json) i [index.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/index.ts).
  * Nou [LanguageSwitcher.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/LanguageSwitcher.tsx) (sincronitza `i18next`, `localStorage` i `PATCH /api/usuaris/me/idioma`) muntat a `LoginPage` i `Navbar` (desktop + mòbil).
  * **Abast real actual:** les traduccions cobreixen `common`, `errors`, `auth`, `legal`, `LoginPage`, `ResetPasswordPage`, `LegalConsentPage` i `ForceChangePasswordModal`. Les **~35 pàgines de funcionalitat restants** (i els labels dels desplegables de `Navbar.tsx`, `ErrorBoundary.tsx` i `ConfirmModal.tsx`) encara contenen textos en català i queden llestes per migrar incrementalment sobre aquesta base.
* **Qualitat Frontend (`QueryClient`, ESLint, Vitest, CI):**
  * [queryClient.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/lib/queryClient.ts) + `<QueryClientProvider>` i `import './i18n'` a [main.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/main.tsx).
  * Configuracions [eslint.config.js](file:///Users/eric.zapater/Developer/trainee/frontend-pre/eslint.config.js) i [vitest.config.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/vitest.config.ts), scripts `lint` i `test` a [package.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/package.json), i pas `npm run test` afegit a [ci.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/ci.yml).
  * 5 suites Vitest (11 tests): `src/utils/url.test.ts`, `src/utils/errors.test.ts`, `src/api/client.test.ts`, `src/features/finances/financeUtils.test.ts` i `src/i18n/i18n.test.ts`.
  * `frontend-pre/package-lock.json` verificat amb **0** referències a `jfrog.io`.

### 6.3 Wave 4 — i18n Core (`CA`/`ES`/`EN`) + Hardening Backend P1/P2
* **Frontend `frontend-pre` i18n (Wave 1):**
  * Shell compartit traduït: [ErrorBoundary.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ErrorBoundary.tsx), [ConfirmModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ConfirmModal.tsx), [App.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/App.tsx) (`PageFallback`, `ProtectedRoute`, `ImpersonationBanner`).
  * [Navbar.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/Navbar.tsx) complet (desktop + submenú Finances + drawer mòbil + `title`/`aria-label`), eliminat el badge `PRE`.
  * 7 pàgines diàries traduïdes íntegrament a CA/ES/EN: [DashboardPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/DashboardPage.tsx) (sense text "Entorn PRE"), [SystemLogsPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/SystemLogsPage.tsx), [SettingsPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/SettingsPage.tsx), [CoachCompetitionsPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/CoachCompetitionsPage.tsx), [ActivitatsManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ActivitatsManagerPage.tsx), [WeeksManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/WeeksManagerPage.tsx) i [AthleteCompetitionsPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AthleteCompetitionsPage.tsx).
  * Netejats els 2 problemes d'ESLint de Wave 3: inicialització lazy a [AuthContext.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/context/AuthContext.tsx) i `catch (err: unknown)` amb `getApiErrorMessage` a [ForceChangePasswordModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ForceChangePasswordModal.tsx) (**0 errors, 0 warnings**).
  * **Abast actual d'i18n:** shell + auth/legal + `Navbar` + 11 pàgines (`LoginPage`, `ResetPasswordPage`, `LegalConsentPage`, `ForceChangePasswordModal`, `DashboardPage`, `SystemLogsPage`, `SettingsPage`, `CoachCompetitionsPage`, `ActivitatsManagerPage`, `WeeksManagerPage`, `AthleteCompetitionsPage`). Resten **~28 pàgines** de funcionalitat per traduir incrementalment.
* **Revocació JWT persistent + Idempotència d'avisos (`000068`):**
  * Migració [000068_token_version_and_avisos_unique.up.sql](file:///Users/eric.zapater/Developer/trainee/backend/migrations/000068_token_version_and_avisos_unique.up.sql) / `.down.sql`: columna `usuaris.token_version INT NOT NULL DEFAULT 1`, deduplicació segura amb `ctid` i 2 índexs únics parcials a `fin_avisos_cobrament_log`.
  * `ON CONFLICT DO NOTHING` a `LogBillingNoticeSent` ([finances_phase2.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_phase2.go)).
  * `TokenVersion` a [models.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/models/models.go) i [jwt.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/auth/jwt.go), increment automàtic a `UpdateUsuariPassword` i desactivació a `ToggleUserStatus` ([usuaris.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/usuaris.go)), `GetUsuariAuthState` a [store.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/store.go).
  * Cache en memòria de 15 s a [revocation.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/auth/revocation.go) invalidada immediatament per `RevokeUserTokensBefore`. `JWTAuth` i `OptionalJWTAuth` ([middleware/jwt.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/jwt.go)) reben `s` a tots els grups de [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go). Compatibilitat amb tokens antics (`tv == 0` tractat com `1`). Test `TestJWTAuthTokenVersionAndCacheInvalidation` a [middleware_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/middleware/middleware_test.go).
* **Auditoria `rows.Err()` i propagació d'errors:**
  * Afegit `rows.Err()` als **79** bucles pendents repartits en 17 fitxers d'`internal/store/` + els **8** bucles de [statistics.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/statistics.go) (ara **0 bucles pendents**).
  * [statistics.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/statistics.go) propaga errors reals de BD (`fmt.Errorf("...: %w", err)`) en lloc de retornar HTTP `200` amb zeros.
* **Helper centralitzat `respondInternalError`:**
  * Nou [errors.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/errors.go) que registra `[req=<request_id>]` al log intern i retorna `500` només amb missatge públic.
  * Aplicat a [auth.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/auth.go), [admin.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/admin.go), [statistics.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/statistics.go), [system_logs.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/system_logs.go) i els **59** retorns `500 err.Error()` de [finances.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/finances.go) (preservant tots els `400`/`403`/`404`/`409`).
  * Test `TestRespondInternalErrorDoesNotLeak` a [security_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/security_test.go).

### 6.4 Wave 5 — `frontend-pre` i18n Wave 2 (`CA`/`ES`/`EN`, pàgines d'atleta i comunitat)
* **Helper de format de dates:** afegit `getDateLocale(lang?: string)` (`ca-ES`, `es-ES`, `en-GB`) a [index.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/index.ts) amb test unitari a [i18n.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/i18n.test.ts) (incl. paritat estricta de claus entre idiomes).
* **Diccionaris sincronitzats:** afegides 6 seccions completes (+403 línies per idioma) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json): `messages`, `feedback`, `wellness` (incl. `modal`), `profile`, `announcements` i `calendar` (`days.0`..`days.6`).
* **6 pàgines + 1 modal migrats a `useTranslation()`** (preservant tots els valors enum de backend):
  * [MissatgesPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/MissatgesPage.tsx) (guards de polling/visibilitat intactes, `getDateLocale`).
  * [FeedbackTicketsPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FeedbackTicketsPage.tsx) (enums `'bug'`, `'petició'`, `'pendent'`, `'en curs'`, `'desplegat'`, `'descartat'` preservats).
  * [WellnessPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/WellnessPage.tsx) (Hooper/Foster, Borg RPE, semàfor d'entrenador) i [WellnessDetailModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/WellnessDetailModal.tsx) (`getDateLocale`, `aria-label` al botó de tancament).
  * [ProfilePage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ProfilePage.tsx) (`handleChangeIdioma` actualitza `i18next` + `localStorage` a l'instant; enums `'NIF'`/`'CIF'`/`'NIE'`/`'Passaport'` i `'CAT'`/`'ESP'`/`'ENG'` preservats).
  * [AnuncisPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AnuncisPage.tsx) (enums de moderació preservats, `safeExternalUrl` intacte, reanomenat `t` → `tag` a `formData.tags.map`).
  * [CalendarPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/CalendarPage.tsx) (dies via `calendar.days.0..6`, estats de setmana via `weeksManager.statusNames.*`, reanomenat `t` → `tpl`).
* **Abast total d'i18n (`frontend-pre`):** shell (`App.tsx`, `ErrorBoundary`, `ConfirmModal`), `Navbar`, `LanguageSwitcher`, `ForceChangePasswordModal`, `WellnessDetailModal` i **16 de 43 pàgines** (`LoginPage`, `ResetPasswordPage`, `LegalConsentPage`, `DashboardPage`, `SystemLogsPage`, `SettingsPage`, `CoachCompetitionsPage`, `ActivitatsManagerPage`, `WeeksManagerPage`, `AthleteCompetitionsPage`, `MissatgesPage`, `FeedbackTicketsPage`, `WellnessPage`, `ProfilePage`, `AnuncisPage`, `CalendarPage`). Resten **27 pàgines** + components de suport.
* **Nota de rendiment:** el chunk d'entrada `index` ha pujat a **513.05 kB (156.42 kB gz)** en incloure els 3 diccionaris estàtics (avís Vite >500 kB); recomanat carregar els idiomes no actius amb `import()` dinàmic un cop s'avanci amb les properes waves.

### 6.5 Wave 6 — `frontend-pre` i18n Wave 3 (`CA`/`ES`/`EN`, admin, material, tests, estadístiques i formulari públic)
* **Diccionaris sincronitzats:** afegida `"moreActions"` sota `"common"` i 7 seccions completes (+376 línies per idioma) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json): `adminUsers`, `adminStorage`, `adminBillingSync`, `material`, `testsManager`, `statistics` i `publicForm`.
* **2 components compartits migrats a `useTranslation()`:**
  * [RowActionsMenu.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/RowActionsMenu.tsx) (`common.moreActions` a `aria-label`/`title` per defecte).
  * [FormChoiceField.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/FormChoiceField.tsx) (missatges de validació i placeholders traduïts via `i18n.t`/`t`; `ALTRES_TOKEN`, `serializeChoiceAnswer` i `parseRawChoice` mantenen literalment `Altres:` per compatibilitat amb el parser del backend).
* **7 pàgines migrades a `useTranslation()`** (`getDateLocale(i18n.language)`, `catch (err: unknown)` + `getApiErrorMessage`, enums intactes):
  * [AdminDashboardPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AdminDashboardPage.tsx) (rols `'tots'`/`'atleta'`/`'entrenador'`/`'admin'` preservats).
  * [AdminR2StoragePage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AdminR2StoragePage.tsx).
  * [AdminBillingSyncPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AdminBillingSyncPage.tsx) (tiers/semafors i `<option value>` fiscals preservats; reanomenat `t` → `tier`).
  * [MaterialManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/MaterialManagerPage.tsx) (estats `'all'`/`'pendent'`/`'confirmada'`/`'entregada'`/`'cancelada'` preservats; reanomenat `t` → `size`; `aria-label` als modals).
  * [TestsManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/TestsManagerPage.tsx) (estats `'resolt'`/`'cancelat'` preservats; suggeriments traduïts; `aria-label` al modal).
  * [StatisticsPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/StatisticsPage.tsx) (`formatEUR` i `toLocaleDateString` amb `dateLocale`; claus `'acceptat'`/`'contactat'`/`'pendent'`/`'descartat'` i `'Altres'` preservades).
  * [PublicFormPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/PublicFormPage.tsx) (afegit `<LanguageSwitcher compact />` a dalt a la dreta).
* **Abast total d'i18n (`frontend-pre`):** shell (`App.tsx`, `ErrorBoundary`, `ConfirmModal`), `Navbar`, `LanguageSwitcher`, `ForceChangePasswordModal`, `WellnessDetailModal`, `RowActionsMenu`, `FormChoiceField` i **23 de 43 pàgines**. Resten **20 pàgines** + 7 components de suport.
* **Nota de rendiment:** el chunk d'entrada `index` ha pujat a **558.81 kB (172.91 kB gz)** en incloure els 3 diccionaris estàtics (avís Vite >500 kB); recomanat aplicar lazy-load als idiomes no actius.

### 6.6 Wave 7 — `frontend-pre` i18n Wave 4 (`CA`/`ES`/`EN`, Formularis i Acadèmia)
* **Diccionaris sincronitzats:** afegides 7 seccions completes (+356 línies per idioma) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json): `formTags`, `formsManager`, `formBuilder`, `formResponses`, `academiaCatalog`, `academiaLesson` i `academiaContent`.
* **2 components de suport migrats a `useTranslation()`** *(nota: `MarkdownContent.tsx` no conté cadenes de UI)*:
  * [FormTagsInput.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/FormTagsInput.tsx) (`t` → `tagItem`; `DEFAULT_TAG_SUGGESTIONS` amb `'onboarding'` preservat literalment).
  * [AcademiaLessonContent.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/AcademiaLessonContent.tsx) (`resumedBanner` → `resumedAtTime`; `safeExternalUrl` i `validateChoiceQuestion` intactes; `aria-label` al lightbox).
* **5 pàgines migrades a `useTranslation()`** (enums/tags intactes, `getDateLocale`, `catch (err: unknown)` + `getApiErrorMessage`):
  * [FormsManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FormsManagerPage.tsx) (`t` → `tag`/`tagStat`; fixat `react-hooks/preserve-manual-memoization` extreient `const lang = i18n.language`; `aria-label` als modals).
  * [FormBuilderPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FormBuilderPage.tsx) (`for (const t ...)` → `tag`; tipus `qTipus` preservats; `aria-label` al modal).
  * [FormResponsesPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FormResponsesPage.tsx) (estats `'pendent'|'contactat'|'acceptat'|'descartat'`, `'CAT'|'ESP'|'ENG'`, `'si'|'no'` i `'altres:'` preservats; `aria-label` als 2 modals).
  * [AcademiaCatalogPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AcademiaCatalogPage.tsx) (`t` → `tag`/`tagItem`; filtres `'ALL'|'PUBLISHED'|'DRAFT'|'PENDING'` i `'__none__'` preservats).
  * [AcademiaLessonPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AcademiaLessonPage.tsx) (afegit `<LanguageSwitcher compact />` a la capçalera pública magic-link).
* **Abast total d'i18n (`frontend-pre`):** shell (`App.tsx`, `ErrorBoundary`, `ConfirmModal`), `Navbar`, `LanguageSwitcher`, `ForceChangePasswordModal`, `WellnessDetailModal`, `RowActionsMenu`, `FormChoiceField`, `FormTagsInput`, `AcademiaLessonContent` i **28 de 43 pàgines**. Resten **15 pàgines** + **4 components de suport**.
* **Nota de rendiment:** el chunk d'entrada `index` ha pujat a **605.30 kB (186.40 kB gz)** en incloure els 3 diccionaris estàtics (avís Vite >500 kB); recomanat aplicar lazy-load als idiomes no actius.

### 6.7 Wave 8 — `frontend-pre` i18n Wave 5 (`CA`/`ES`/`EN`, Club públic, llistats, detall i cotxe compartit)
* **Diccionaris sincronitzats:** afegides 8 seccions completes (+309 línies per idioma) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json): `clubCarpoolSelector`, `clubAlbum`, `clubGpx`, `clubExterns`, `clubSortidesList`, `clubCampsList`, `clubSortidaDetail` i `clubCarpool`.
* **3 components de suport migrats a `useTranslation()`** (preservant `safeExternalUrl` i tots els enums de backend):
  * [ClubCarpoolSelector.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ClubCarpoolSelector.tsx) (`eventLabel` retrocompatible amb default `clubCarpoolSelector.defaultEventLabel`; enums `'propi'|'ofereix_cotxe'|'passatger'|'pendent_cotxe'` intactes).
  * [ClubHoffmanAlbum.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ClubHoffmanAlbum.tsx) (`entityLabel` retrocompatible, `getDateLocale(i18n.language)`, `catch (err: unknown)` + `getApiErrorMessage`, `aria-label` als controls del lightbox).
  * [ClubGpxMapAndProfile.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ClubGpxMapAndProfile.tsx) (reanomenat `t` → `tr` a `tracks.filter`/`tracks.find`; tooltip `'Punt de sortida'` sincronitzat a les deps del layer `useEffect`; fallback `emptyMessage` preservant `<code>.gpx</code>`; `'ALL'`, `'topo'|'osm'` intactes).
* **5 pàgines migrades a `useTranslation()`** (enums/camps API intactes, `getDateLocale`, `catch (err: unknown)` + `getApiErrorMessage`):
  * [ClubExternsCrmPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubExternsCrmPage.tsx) (camp API `captat_per_la_secta` i filtres `''|'true'|'false'` intactes).
  * [ClubSortidesListPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubSortidesListPage.tsx) (estats `'esborrany'|'oberta'|'tancada'|'realitzada'` i tabs `'UPCOMING'|'PAST'|'ALL'` intactes).
  * [ClubTrainingCampsListPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubTrainingCampsListPage.tsx) (reanomenat `t` → `tab` a la llista de pestanyes; estats intactes).
  * [ClubSortidaDetailPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubSortidaDetailPage.tsx) (afegit `<LanguageSwitcher compact />` a la capçalera pública; `safeExternalUrl`, `getDateLocale`, enums intactes).
  * [ClubCarpoolHubPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubCarpoolHubPage.tsx) (`EVENT_TYPE_BADGE` refactoritzat a `EVENT_TYPE_BADGE_CLASS`; `eventLabel` traduït a `<ClubCarpoolSelector />`; enums `'sortida'|'cursa'|'training_camp'`, `'acceptar'|'rebutjar'`, `'pendent'`, `'intern'|'extern'` intactes).
* **Abast total d'i18n (`frontend-pre`):** shell (`App.tsx`, `ErrorBoundary`, `ConfirmModal`), `Navbar`, `LanguageSwitcher`, `ForceChangePasswordModal`, `WellnessDetailModal`, `RowActionsMenu`, `FormChoiceField`, `FormTagsInput`, `AcademiaLessonContent`, `ClubCarpoolSelector`, `ClubHoffmanAlbum`, `ClubGpxMapAndProfile` (**12 components compartits/suport**) i **33 de 43 pàgines**. Resten **10 pàgines + 1 component (`BankReconciliationTab`)** distribuïts en **3 waves (Waves 9, 10 i 11)**.
* **Nota de rendiment:** el chunk d'entrada `index` ha pujat a **644.33 kB (199.30 kB gz)** en incloure els 3 diccionaris estàtics (avís Vite >500 kB); es resoldrà a Wave 11 amb lazy-load dels idiomes no actius.

### 6.8 Wave 9 — `frontend-pre` i18n Wave 6 (`CA`/`ES`/`EN`, Camp detall, gestors de Club i Acadèmia)
* **Diccionaris sincronitzats:** afegides 4 seccions completes (+498 línies per idioma) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json): `clubCampDetail`, `clubSortidesManager`, `clubCampsManager` i `academiaManager`.
* **4 pàgines migrades a `useTranslation()`** (enums/camps API intactes, `getDateLocale`, `catch (err: unknown)` + `getApiErrorMessage`, `aria-label` als modals):
  * [ClubTrainingCampDetailPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubTrainingCampDetailPage.tsx) (`<LanguageSwitcher compact />` en vista pública; `entityLabel` i `emptyMessage` traduïts; respostes booleanes `'SI'`/`'NO'` i `safeExternalUrl` intactes; `t` a deps de `loadCamp`).
  * [ClubSortidesManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubSortidesManagerPage.tsx) (`buildDefaultModalitats(t)`, `getDateLocale`, tipat estricte al `<select>` d'estat eliminant `as any`, enums de transport/tipus/estat intactes).
  * [ClubTrainingCampsManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubTrainingCampsManagerPage.tsx) (`buildEmptyNivell`, `formatCampEstatLabel` i `formatInvoiceStatus`; sub-tabs P&L tipades `as const` eliminant `as any`; `calcReverseVat`, `unitats.codi === 'CAMP'` i enums intactes).
  * [AcademiaManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AcademiaManagerPage.tsx) (reanomenat `t` → `tag` al pool de tags, `getDateLocale`, snippets Markdown traduïts, prefixos R2 i `FormTagsInput` intactes).
* **Abast total d'i18n (`frontend-pre`):** **12 components compartits/suport** i **37 de 43 pàgines**. Resten **6 pàgines + 1 component (`BankReconciliationTab`)** distribuïts en **2 waves (Waves 10 i 11)**.
* **Nota de rendiment:** el chunk d'entrada `index` ha pujat a **702.53 kB (216.63 kB gz)** en incloure els 3 diccionaris estàtics (avís Vite >500 kB); es resoldrà a Wave 11 amb lazy-load dels idiomes no actius.

---

### 6.9 Wave 10 — `frontend-pre` i18n Wave 7 (`CA`/`ES`/`EN`, Coaching i gestió d'equip)
* **Diccionaris sincronitzats:** afegides 5 seccions completes (+506 línies per idioma) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json): `coachSubmissions`, `nutricio`, `teamRaces`, `teamPlanning` i `athletesManager`.
* **5 pàgines migrades a `useTranslation()`** (enums/tokens API intactes, `getDateLocale`, `catch (err: unknown)` + `getApiErrorMessage`, `aria-label` als botons de tancament de modals):
  * [CoachSubmissionsMatrixPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/CoachSubmissionsMatrixPage.tsx) (`daysShort` localitzats; preservats `statusFilter`, `sortField`, `sortDirection`, `w.estat === 'oberta'`, `ath.estat`, `ath.wellness.alerta`; `catch (err: unknown)` + `getApiErrorMessage`; `aria-label` al modal de detall).
  * [NutricioManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/NutricioManagerPage.tsx) (`planForm.titol` inicialitzat amb `t('nutricio.defaultPlanTitle')`, `t` afegit a deps de `loadData`, 4 crides `toLocaleDateString('ca-ES')` substituïdes per `getDateLocale(i18n.language)`, eliminat `as any` al filtre d'estat, preservats `'actiu' | 'inactiu'`, `aria-label` als 3 modals i toast).
  * [TeamRacesPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/TeamRacesPage.tsx) (reanomenada variable `t` ombrejada → `obj`; `makeBlankModality` i noms per defecte localitzats; `getDateLocale`; passats `emptyMessage` i `eventLabel={t('clubCarpool.eventLabelRace')}`; preservats `estat`, `tipusObjectiu`, `privacitat`, tipus de transport i `safeExternalUrl`; `catch (err: unknown)` + `getApiErrorMessage`; `aria-label` als 2 modals).
  * [TeamPlanningPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/TeamPlanningPage.tsx) (reanomenada variable `t` ombrejada → `testItem`; `DIES_SETMANA` substituït per `days` i `daysShort`; preservats `activeTab`, `atletaStatusFilter`, `comp.estat`, `comp.tipus`, `w.estat`, `p.estat` i `safeExternalUrl`; `aria-label` als 2 modals).
  * [AthletesManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AthletesManagerPage.tsx) (**invariant crític preservat:** `DEACTIVATION_REASONS` manté les cadenes canòniques catalanes com a `<option value>`, payload d'API i comparació `=== 'Altres'`; només es tradueix la visualització amb `DEACTIVATION_REASON_KEYS` i `defaultValue: reason`; `toLocaleString('ca-ES')` substituït per `getDateLocale`; preservats `forma_pagament`, `tipus_id_fiscal`, `pais`, `periodicitat_mesos`; `catch (err: unknown)` + `getApiErrorMessage`; `aria-label` als 5 modals).
* **Abast total d'i18n (`frontend-pre`):** **12 components compartits/suport** i **42 de 43 pàgines**. Només resta **1 wave (Wave 11)**: `FinanceAdminPage`, `BankReconciliationTab` i lazy-load dels JSON d'idiomes.
* **Nota de rendiment:** el chunk d'entrada `index` ha pujat a **768.11 kB (237.12 kB gz)** en incloure els 3 diccionaris estàtics (avís Vite >500 kB); es resoldrà a Wave 11 amb lazy-load dels idiomes no actius.

---

### 6.10 Wave 11 — Lazy-load d'i18n i traducció final ERP (100% `frontend-pre`)
* **Lazy-load dinàmic de diccionaris JSON (`CA`/`ES`/`EN`):**
  * [i18n/index.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/index.ts): eliminats els imports estàtics dels 3 diccionaris; afegit mapa `LOCALE_LOADERS` amb `import('./ca.json' | './es.json' | './en.json')`, deduplicació `inFlightLoads`, `initAsync: false` (API `i18next` v27), `ensureLanguageLoaded`, `initI18n()` i `changeAppLanguage(lang)`.
  * Actualitzats [main.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/main.tsx) (`void initI18n().then(...)`), [LanguageSwitcher.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/LanguageSwitcher.tsx), [AuthContext.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/context/AuthContext.tsx) i [ProfilePage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ProfilePage.tsx) (eliminat `i18n` no utilitzat).
  * [i18n.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/i18n.test.ts): afegit 4t test que valida `initI18n()` i la càrrega dinàmica via `changeAppLanguage('es' | 'en' | 'ca')`.
  * **Impacte en bundle:** el chunk d'entrada `index` baixa de **768.11 kB (237.12 kB gz)** a **414.11 kB (123.22 kB gz)** (**−354.00 kB / −46.1%**, **0 avisos >500 kB de Vite**), emetent 3 chunks separats: `ca-0_FxEw2T.js` (`178.61 kB` / `56.70 kB gz`), `es-DsPCRxDw.js` (`182.15 kB` / `56.91 kB gz`) i `en-iddfoU-2.js` (`164.91 kB` / `51.91 kB gz`).
* **Diccionaris sincronitzats (4.190 línies per idioma, paritat 100%):** afegits `bankReconciliation` (+187 línies) i `financeAdmin` complet (`tabs`, `header`, `msg`, `graella`, `resum`, `tresoreria`, `vendes`, `compres`, `despeses`, `liquidacio`, `config`, `modals`) a [ca.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/ca.json), [es.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/es.json) i [en.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/i18n/en.json).
* **Fitxers ERP migrats a `useTranslation()` (enums i càlculs intactes):**
  * [BankReconciliationTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/BankReconciliationTab.tsx): `fmtEur` amb `getDateLocale(i18n.language)`, `catch (err: unknown)` + `getApiErrorMessage`, `aria-label={t('common.close')}` i preservació íntegra de tots els enums/estats de conciliació.
  * [FinanceAdminPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FinanceAdminPage.tsx): capçalera, `TAB_TITLES`/`TAB_DESCRIPTIONS`, totes les pestanyes (`graella`, `resum`, `tresoreria`, `vendes`, `compres`, `despeses`, `liquidacio`, `config` amb 8 subpestanyes) i els **16 modals** (`factura`, `abonament`, `compra`, `despesa`, `unitat`, `serie`, `impost`, `article`, `comissio`, `client`, `proveidor`, `conciliar`, `impagat`, `cobraments`, `emailPreview`, `tancarLiquidacio`). Substituïdes les **7 crides `.toLocaleString('ca-ES', ...)`** de `tresoreria` per `dateLocale`, eliminats els `as any` / `err: any` a filtres, subpestanyes, `openFacturaDocument` i `<select>` de modals, i afegit `aria-label={t('common.close')}` (+ `type="button"`) a tots els botons de tancament `<X />`. Preservats tots els invariants ERP (`activeTab`, `reportMode`, `liquidacioModeCalcul`, estats/enums API, `despesa.categoria`, `metode_pagament`, `tipus_id_fiscal`, `calcReverseVat`, `openFacturaDocument`, `downloadAuthenticatedCsv`, `ConfirmModal`).
* **Fita assolida:** **100% d'i18n (`CA`/`ES`/`EN`) completat a `frontend-pre`** (**43 de 43 pàgines** + **13 de 13 components amb UI**; només `ErrorBoundary.tsx` usa `i18n` directament i `MarkdownContent.tsx` és un renderitzador pur sense text UI hardcoded).

---

### 6.11 Wave 12 — Optimització SQL Backend, Batching N+1 i Tancament `DB-01` (P1)
* **Eliminació dels 3 N+1 principals a `internal/store/`:**
  * [club_sortides.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/club_sortides.go): nou helper `loadModalitatsBySortidaIDs` amb `WHERE m.sortida_id = ANY($1::uuid[])` a `ListClubSortides` (**1 + N → 2 queries**).
  * [club_training_camps.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/club_training_camps.go): nous helpers `loadNivellsByCampIDs` i `loadEntrenadorsByCampIDs` amb `ANY($1::uuid[])` a `ListClubTrainingCamps` (**1 + 2N → 3 queries**).
  * [finances_recurring.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_recurring.go): `GetDynamicCashflowForecast` reescrit amb `queryMonthlySums` (`GROUP BY TO_CHAR(..., 'YYYY-MM')` sobre rangs sargables) + `buildCashflowColumns` + `populateCashflowColumns` (**fins a 3·past + 2·(future+1) queries → màx 5 queries en bloc** i propagació d'errors de BD). També corregeix el bug de rollover del dia 31 (`AddDate(0, -1, 0)` sobre el 31 de març) ancorant al dia 1 del mes.
* **Casts `::uuid[]` nadius (0 `::text = ANY` restants):**
  * Eliminades les 8 ocurrències de `::text = ANY` a [club_sortides.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/club_sortides.go), [club_training_camps.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/club_training_camps.go), [academia.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/academia.go) i [statistics.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/statistics.go).
* **Predicats de data sargables + seguretat transaccional:**
  * Nou helper `monthRangeBounds(ym)` a [finances_recurring.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_recurring.go) amb validació estricta `YYYY-MM`.
  * Substituïts tots els filtres `WHERE TO_CHAR(col, 'YYYY-MM') = $1` per `col >= $start::date AND col < $end::date` a `GetGraellaMes`, `emetreGraellaLocked`, `GenerarDespesesRecurrentsMes`, `GetDynamicCashflowForecast`, `GetFinLiquidacioEntrenadors` i `TancarFinLiquidacioEntrenador` ([finances_phase2.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_phase2.go)); mantinguts únicament els `SELECT`/`GROUP BY` de projecció mensual i el join `fl_prev.mes = TO_CHAR(fv.data_emissio, 'YYYY-MM')` sobre columna `TEXT`.
  * Extraïda `tancarLiquidacioSingleCoach` amb `defer tx.Rollback(ctx)` (elimina 5 camins d'error sense rollback a `TancarFinLiquidacioEntrenador`).
* **Nous tests unitaris:** [finances_recurring_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_recurring_test.go) (`TestMonthRangeBounds`, `TestBuildCashflowColumnsNoDay31Rollover`, `TestPopulateCashflowColumnsRunningBalance`).

---

### 6.12 Wave 13 — Neteja Total d'ESLint a `frontend-pre/` (138 → 0E / 0W)
* **Objectiu assolit:** eliminades les **138 troballes (80 errors, 58 warnings)** repartides en **48 fitxers** de `frontend-pre/src/` amb correccions idiomàtiques de React 18 / TypeScript i **0 comentaris `eslint-disable`** (fins i tot s'han eliminat els preexistents a `ActivitatsManagerPage`, `AthleteCompetitionsPage`, `CoachCompetitionsPage`, `SettingsPage` i `WeeksManagerPage`).
* **Resum per categoria:**
  * **Tipatge estricte API, tipus i utilitats (`@typescript-eslint/no-explicit-any` + `preserve-caught-error`):** [academia.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/academia.ts) (`err: unknown` + `{ cause: err }` amb `"ES2022.Error"` a [tsconfig.json](file:///Users/eric.zapater/Developer/trainee/frontend-pre/tsconfig.json)), [entrenador.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/entrenador.ts) (`Competicio[]`), [finances.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/api/finances.ts) (`Record<string, unknown>`), [types/index.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/types/index.ts) (`participants`), [pushNotifications.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/utils/pushNotifications.ts) (`Navigator & { standalone?: boolean }`), més eliminació d'`any` a `AcademiaLessonContent`, `CalendarPage`, `ClubHoffmanAlbum`, `CoachSubmissionsMatrixPage`, `FormResponsesPage`, `PublicFormPage`, `TeamPlanningPage` i `WellnessPage`.
  * **Errors puntuals (`no-useless-assignment`, `no-useless-escape`, `prefer-const`, `react-hooks/purity`, `react-hooks/refs`):** [BankReconciliationTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/BankReconciliationTab.tsx), [AnuncisPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AnuncisPage.tsx), [ClubSortidesListPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubSortidesListPage.tsx) (`useState(() => Date.now())`), [CoachSubmissionsMatrixPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/CoachSubmissionsMatrixPage.tsx), [MissatgesPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/MissatgesPage.tsx) (`activeConvIdRef` actualitzat en `useEffect`), [TeamPlanningPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/TeamPlanningPage.tsx).
  * **Sincronització de props/URL/storage sense `setState` en efecte (Pattern B):** [Navbar.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/Navbar.tsx), [AcademiaLessonContent.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/AcademiaLessonContent.tsx), [ClubGpxMapAndProfile.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ClubGpxMapAndProfile.tsx) (estat derivat `tracks`), [ClubHoffmanAlbum.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ClubHoffmanAlbum.tsx), [AcademiaLessonPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AcademiaLessonPage.tsx) (inicialitzadors lazy `useState`), [NutricioManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/NutricioManagerPage.tsx), [ProfilePage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ProfilePage.tsx) i [PublicFormPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/PublicFormPage.tsx).
  * **Càrregues asíncrones, `useCallback`, ordre de declaració i `exhaustive-deps` (Pattern A + `immutability`):** tots els carregadors declarats abans dels `useEffect` (mantenint tots els hooks per sobre de returns primerencs com a [ClubSortidesManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubSortidesManagerPage.tsx)), invocació diferida segura via `Promise.resolve().then(...)` amb guarda `cancelled`, `useCallback` amb dependències exactes i refs només llegides dins efectes (ex. [FinanceAdminPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FinanceAdminPage.tsx), [ClubCarpoolHubPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubCarpoolHubPage.tsx), [AcademiaManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AcademiaManagerPage.tsx)), i `loadSubmissionForWeek` inline a [CalendarPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/CalendarPage.tsx).

---

### 6.13 Wave 14 — Remats Finals Bloc 2 & CI (`CI-Lint`, `DB-01`, `SEC-12`, `REL-01`)
* **Gate ESLint al CI:** afegit `npm run lint -- --max-warnings=0` a [ci.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/ci.yml) abans dels tests de `frontend-pre`.
* **`DB-01` — `SyncAtletesToFinClients` fora de `GET`:**
  * Retirades les 3 crides d'escriptura implícita de [finances_masters.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_masters.go) (`ListFinClients`), [finances_recurring.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_recurring.go) (`GetGraellaMes`) i [finances_reconciliation.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/finances_reconciliation.go) (`ListFinMovimentsBancaris`).
  * Afegida inserció idempotent *best-effort* del nou atleta a `fin_clients` dins `CreateAtleta` ([usuaris.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/usuaris.go)), preservant `POST /api/finances/clients/sync-atletes` per a resincronització massiva manual.
* **`SEC-12` — Magic Bytes, Content-Type segur i límits de mida per categoria:**
  * [uploader.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/uploader/uploader.go): nous errors sentinella `ErrUploadValidation` (`400`) i `ErrUploadTooLarge` (`413`), `MaxUploadSizeForFolder` (`academia/videos` 500 MiB, `academia` 50 MiB, `gpx`/`finances`/`forms` 20 MiB, resta 25 MiB) i `ValidateUploadedContent` (detecció `http.DetectContentType`, suport BOM UTF-8, bloqueig de MIME/payloads HTML, SVG, `<script>`, shebangs `#!`, ELF/PE/Mach-O i verificació de coherència extensió↔magic bytes per `.jpg/.jpeg/.png/.gif/.webp/.pdf/.zip/.docx/.xlsx/.pptx/.gpx/.csv/.txt/.mp4/.m4v/.mov/.heic/.heif`).
  * Aplicat tant a `UploadAssetR2` com a `UploadFile` amb `io.LimitReader(maxBytes+1)` (protegeix contra `Size` falsificat), neteja de fitxer local parcial si se supera el límit i `ContentType` canònic segur cap a R2.
  * Nous tests unitaris a [uploader_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/uploader/uploader_test.go): `TestMaxUploadSizeForFolder`, `TestValidateUploadedContent` i `TestUploadFileAndAssetRejectOversizedAndDisguised`.
* **`REL-01` — 0 fuites `500 err.Error()` / `fmt.Sprintf` a `handlers/`:**
  * Nou helper `respondUploadError` a [errors.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/errors.go) (`413` per `ErrUploadTooLarge`, `400` per `ErrUploadValidation`, `respondInternalError` per a la resta).
  * Substituïdes les **38** ocurrències de `StatusInternalServerError` amb `err.Error()` i les **3** amb `fmt.Sprintf` a `academia.go`, `anuncis.go`, `club_sortides.go`, `club_training_camps.go`, `competicions.go`, `feedback.go`, `finances.go`, `forms.go`, `material.go`, `settings.go`, `submissions.go`, `team_competitions.go`, `templates.go`, `tests.go` i `wellness.go`.
  * Nou test `TestRespondUploadError` a [security_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/security_test.go).

---

### 6.14 Wave 15 — Bloc 3, Etapa 1 (`ARCH-01` Backend + `FE-07` `DialogProvider`)
* **`ARCH-01` — Migracions amb `database/pgx/v5` (retirada de `github.com/lib/pq`):**
  * [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go): substituït `_ "github.com/golang-migrate/migrate/v4/database/postgres"` per `_ "github.com/golang-migrate/migrate/v4/database/pgx/v5"` amb helper `buildMigrateURL(dbURL)` (converteix `postgres://` / `postgresql://` a `pgx5://` mantenint `.env` intacte).
  * [main_test.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main_test.go): nou test `TestBuildMigrateURL`.
  * [go.mod](file:///Users/eric.zapater/Developer/trainee/backend/go.mod) / [go.sum](file:///Users/eric.zapater/Developer/trainee/backend/go.sum): eliminat `github.com/lib/pq` i afegit `github.com/jackc/pgerrcode v0.0.0-20220416144525-469b46aa5efa` (hash oficial verificat en cache local).
* **`ARCH-01` — `WorkerPool` acotat i drenatge en graceful shutdown:**
  * Nous [worker_pool.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/worker_pool.go) (`NewWorkerPool(workers, queueSize)`, `Submit` no bloquejant amb `recover()` + fallback supervisat sota `WaitGroup` si la cua s'omple, i `Shutdown(ctx)`) i [worker_pool_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/worker_pool_test.go) (3 tests).
  * Nou [async.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/async.go) (`AsyncRunner`, `submitAsync`) connectat a `Handler`, `FinancesHandler`, `ClubSortidesHandler` i `MissatgesHandler` des de `main.go` (`bgPool := jobs.NewWorkerPool(8, 256)` + `bgPool.Shutdown(shutdownCtx)`).
  * Substituïdes les **19** goroutines `go func(...)` soltes a `anuncis.go`, `auth.go` (eliminat també import `"log"` innecessari), `club_sortides.go`, `competicions.go`, `entrenador.go`, `feedback.go`, `finances.go`, `forms.go`, `missatges.go` i `nutricio.go`.
* **`ARCH-01` — Modularització de `store.Store` en 10 interfícies de domini:**
  * [store.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/store.go): dividit en `AuthStore`, `CalendarStore`, `CoachingStore`, `FormsStore`, `SystemStore`, `CommunityStore`, `FinancesStore`, `AcademiaStore`, `ClubStore` i `MessagingStore`, compostes dins `type Store interface` (100% retrocompatible).
  * Acotats els handlers d'un sol domini: [system_logs.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/system_logs.go) (`store.SystemStore`), [statistics.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/statistics.go) (`store.SystemStore`) i [club_carpool.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/club_carpool.go) (`store.ClubStore`).
* **`FE-07` — `DialogProvider` accessible (0 `window.confirm` / `alert`):**
  * Estès [ConfirmModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/ConfirmModal.tsx) amb `hideCancel?: boolean`.
  * Creats [DialogContext.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/context/DialogContext.tsx) (cua FIFO, `confirm` i `alert` basats en promeses i `useCallback` estable) i [DialogContext.test.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/context/DialogContext.test.tsx) (3 tests RTL: confirm `true`, cancel/`Escape` `false`, alert sense botó cancel·lar). Muntat a [App.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/App.tsx).
  * Substituïdes les **19 `window.confirm(...)`** i **18 `alert(...)`** a **17 fitxers**: `ClubHoffmanAlbum`, `AcademiaLessonPage`, `AcademiaManagerPage`, `ActivitatsManagerPage`, `AdminDashboardPage`, `AdminR2StoragePage`, `ClubSortidaDetailPage`, `ClubSortidesManagerPage`, `ClubTrainingCampDetailPage`, `ClubTrainingCampsManagerPage`, `CoachCompetitionsPage`, `FormBuilderPage`, `FormsManagerPage`, `MaterialManagerPage`, `NutricioManagerPage`, `ProfilePage` i `TeamRacesPage`.

---

### 6.15 Wave 16 — Bloc 3, Etapa 2a (Descomposició de `Navbar.tsx` + 6 pestanyes de `FinanceAdminPage.tsx`)
* **Navegació declarativa (`Navbar.tsx` 1.301 → 464 LOC, −837 LOC / −64.3%):**
  * Creat [navigation.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/config/navigation.ts) (`706` LOC) com a font única de veritat (`NAV_GROUPS`, `getVisibleNavGroups`, `isNavGroupActive`, `isNavItemActive`) mantenint 1:1 els rols, icones, rutes, `matchQuery` de finances, `mobileOnly`/`desktopStandaloneAfter` d'`/competicions/atleta`, `directLinkWhen` d'Acadèmia, badges `unread` i claus i18n.
  * Creat [navigation.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/config/navigation.test.ts) (`106` LOC, **5 tests**): visibilitat per atleta/entrenador/admin+finances+acadèmia i matching d'ítems/grups (exacte, `matchPaths`, query string i prefixos).
  * Refactoritzat [Navbar.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/Navbar.tsx) (`464` LOC) per renderitzar tant el menú desktop com el drawer mòbil iterant `visibleGroups`; el chunk d'entrada `index` baixa de **418.56 kB** a **396.54 kB (123.94 kB gz)**.
* **Descomposició `FinanceAdminPage.tsx` — Lot 1 (`7.603 → 5.901 LOC`, −1.702 LOC / −22.4%):**
  * Estès [financeUtils.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/financeUtils.ts) amb `QuickDatePreset` i `getQuickDatePresetRange` + **4 tests nous** a [financeUtils.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/financeUtils.test.ts) (incl. salt de gener a desembre de l'any anterior).
  * Extraïts **6 components de pestanya** sota `frontend-pre/src/features/finances/tabs/` amb filtres locals i props tipades (zero `any`, zero `useEffect` de sincronització):
    * [FinanceGraellaTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceGraellaTab.tsx) (`397` LOC)
    * [FinanceResumTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceResumTab.tsx) (`191` LOC)
    * [FinanceTresoreriaTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceTresoreriaTab.tsx) (`284` LOC)
    * [FinanceVendesTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceVendesTab.tsx) (`481` LOC — manté `vendesStatusFilter` elevat per l'enllaç directe des de `liquidacio` cap a esborranys)
    * [FinanceCompresTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceCompresTab.tsx) (`321` LOC)
    * [FinanceDespesesTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceDespesesTab.tsx) (`342` LOC)
  * Netejats els imports innecessaris a [FinanceAdminPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FinanceAdminPage.tsx) (`RowActionsMenu`, `Search`, `Filter`, `CreditCard`, `Zap`, `openFacturaDocument`).

---

### 6.16 Wave 17 — Bloc 3, Etapa 2b (Descomposició completa de `FinanceAdminPage.tsx`)
* **Reducció acumulada:** [FinanceAdminPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FinanceAdminPage.tsx) passa de **5.901 → 1.990 LOC** (**−3.911 LOC** a Wave 17; **7.603 → 1.990 LOC / −5.613 LOC / −73.8%** sumant Waves 16 i 17), quedant com un orquestrador pur d'estat i handlers sense JSX de pestanyes ni modals de domini inline (només manté `ConfirmModal`).
* **Tipus compartits:** creat [types.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/types.ts) (`221` LOC) amb `ConfigSubtabKey`, `CoachOption`, `FinanceNotifyFn`, `ConfirmDialogState` i els 15 tipus de formularis i modals (zero `any`).
* **2 pestanyes restants extraïdes (`src/features/finances/tabs/`):**
  * [FinanceLiquidacioTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceLiquidacioTab.tsx) (`735` LOC — estat `expandedLiquidacioCoach` localitzat).
  * [FinanceConfigTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/tabs/FinanceConfigTab.tsx) (`1.174` LOC — les 8 subpestanyes i `filterOnlySenseNif` localitzat; manté `activeConfigSubtab` elevat per al salt directe des de `liquidacio`).
* **16 modals agrupats en 3 mòduls (`src/features/finances/modals/`):**
  * [FinanceOperationsModals.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/modals/FinanceOperationsModals.tsx) (`856` LOC — Factura venda, Abonament, Compra, Despesa).
  * [FinanceMastersModals.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/modals/FinanceMastersModals.tsx) (`1.162` LOC — Unitat negoci, Sèrie, Impost, Article, Comissió, Client fiscal, Proveïdor).
  * [FinanceWorkflowModals.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/modals/FinanceWorkflowModals.tsx) (`558` LOC — Conciliar cobrament, Impagat, Cobraments parcials, Email preview amb `<iframe sandbox="">` preservat, Tancar liquidació).
* **Neteja d'imports a `FinanceAdminPage.tsx`:** retirats `updateFinConfiguracio`, `syncAtletesToClients`, `executarAvisosCobrament`, `downloadAuthenticatedCsv`, `BillingEmailPreviewResponse` i totes les icones `lucide-react` no usades (deixant només `RefreshCw`, `CheckCircle2`, `AlertCircle` i `ChevronRight`).

---

### 6.17 Wave 18 — Bloc 3, Etapa 2c (`queryKeys.ts` + Descomposició `BankReconciliationTab` i `AcademiaManagerPage` + TanStack Query)
* **Base de TanStack Query:**
  * Creat [queryKeys.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/lib/queryKeys.ts) (`18` LOC) amb claus jeràrquiques per `finances` (`all`, `reconciliation()`, `reconciliationAlies()`, `masters()`, `factures()`, `compres()`, `despeses()`) i `academia` (`all`, `manager()`, `catalog()`, `lesson(id)`, `analytics(id)`).
  * Creat [queryKeys.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/lib/queryKeys.test.ts) (`29` LOC, **3 tests**).
* **`BankReconciliationTab.tsx` (`1.936 → 807 LOC`, −1.129 LOC / −58.3%):**
  * Creat [reconciliationUtils.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/reconciliation/reconciliationUtils.ts) (`21` LOC) amb `guessCleanPersonName` i [reconciliationUtils.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/reconciliation/reconciliationUtils.test.ts) (`33` LOC, **4 tests**).
  * Extrets [ReconciliationAliesModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/reconciliation/ReconciliationAliesModal.tsx) (`90` LOC) i [ReconciliationActionModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/finances/reconciliation/ReconciliationActionModal.tsx) (`1.275` LOC — muntat amb `key={modalContext.mov.id}`, estat inicial síncron sense `useEffect`, i `useMutation` per `conciliarMovimentBancari`).
  * Refactoritzat [BankReconciliationTab.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/components/BankReconciliationTab.tsx) (`807` LOC): `loadAll`/`useEffect` substituït per `useQuery` (`queryKeys.finances.reconciliation()` i `queryKeys.finances.reconciliationAlies()`), i `useMutation` + `invalidateQueries` per importació CSV, conciliació batch de verds, confirmació ràpida, ignorar/reactivar, desfer i esborrar àlies. Banner inline d'error amb botó de reintent.
* **`AcademiaManagerPage.tsx` (`1.681 → 456 LOC`, −1.225 LOC / −72.9%):**
  * Extrets [AcademiaCategoriesModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/academia/AcademiaCategoriesModal.tsx) (`123` LOC — `useMutation` per crear/esborrar categories invalidant `queryKeys.academia.all`), [AcademiaAnalyticsModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/academia/AcademiaAnalyticsModal.tsx) (`268` LOC — `useQuery` amb `queryKeys.academia.analytics(lessonId)`, `analyticsTab`/`analyticsSearch` localitzats i estat d'error inline) i [AcademiaLessonEditorModal.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/features/academia/AcademiaLessonEditorModal.tsx) (`892` LOC — muntat amb `key={id | 'new'}`, `useMutation` per crear categoria inline i desar lliçó invalidant `queryKeys.academia.all`).
  * Refactoritzat [AcademiaManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/AcademiaManagerPage.tsx) (`456` LOC): `useQuery({ queryKey: queryKeys.academia.manager(), enabled: hasAcademiaEditAccess })` + `useMutation` per esborrar lliçó i regenerar `magic_token`. Preservada l'obertura automàtica `?new=1` i `?edit=UUID`.
* **Nota de desplegament:** les Waves 1–18, el fix de Node 22 al CI (`38a1dd7`), la fusió dels menús Entrenador/Planificació (`ce279d4`) i el fix del `500` de wellness (`6149cb9`) ja estan desplegats a `origin/pre`.

---

### 6.18 Wave 19 — Bloc 4: SRE Observabilitat (`log/slog` JSON + `/metrics` dual)
* **Nou paquet sense dependències externes (`backend/internal/observability/`):**
  * [logger.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/observability/logger.go): `ParseLogLevel`, `NewLogger` i `InitLogger(env, format, level)` sobre `log/slog` (`LOG_FORMAT=json|text`, `LOG_LEVEL=debug|info|warn|error`), amb atributs base `service="trainee-backend"` i `env`, redirigint també el paquet `log.*` estàndard via `slog.SetDefault`.
  * [metrics.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/observability/metrics.go): `Registry` concurrent (`sync.Mutex` + `sync/atomic`) amb:
    * **RED HTTP:** `trainee_http_requests_total{method,route,status_class}` (ruta normalitzada via `c.FullPath()` o `"unmatched"`), `trainee_http_request_duration_seconds` (histograma de 11 buckets + `+Inf`) i `trainee_http_in_flight_requests`.
    * **Runtime Go:** `trainee_process_uptime_seconds`, `trainee_go_goroutines`, `trainee_go_mem_alloc_bytes`, `trainee_go_mem_sys_bytes`, `trainee_go_gc_cycles_total`.
    * **PostgreSQL (`pgxpool`):** `trainee_db_pool_{acquired_conns,idle_conns,total_conns,max_conns,acquire_total,empty_acquire_total,canceled_acquire_total}`.
    * **WorkerPool:** `trainee_worker_pool_{queued,capacity,submitted_total,fallbacks_total,panics_total}`.
    * **Doble format:** Prometheus `text/plain; version=0.0.4; charset=utf-8` per defecte, o JSON estructurat amb `?format=json` / `Accept: application/json` (incl. `avg_latency_ms`, `p95_estimate_ms` i `top_routes`).
    * **Seguretat fail-closed:** si `METRICS_TOKEN` està definit, exigeix `Authorization: Bearer <token>` o `X-Metrics-Token: <token>` (`subtle.ConstantTimeCompare`, `401` si falla). Si és buit, rebutja peticions amb `X-Forwarded-For` o IP pública (`403`) i només permet loopback/RFC1918 directe.
    * **Logs d'accés estructurats (`GinMiddleware`):** `http_request` amb `request_id`, `method`, `path`, `route`, `status`, `latency_ms`, `bytes`, `client_ip`, `user_agent` (`Error` per `5xx`, `Warn` per `4xx`, `Info` per `<400`, ometent soroll `200` a `/health` i `/metrics`).
  * [observability_test.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/observability/observability_test.go): tests de JSON `slog` i nivells, registre de mètriques RED, sortida Prometheus i JSON, i guàrdia d'autorització amb i sense `METRICS_TOKEN`.
* **Cablejat al backend:**
  * [config.go](file:///Users/eric.zapater/Developer/trainee/backend/config/config.go): afegits `LOG_FORMAT` (`"json"`), `LOG_LEVEL` (`"info"`) i `METRICS_TOKEN` (`""`).
  * [postgres.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/store/postgres.go): nou mètode `PoolStats() *pgxpool.Stat`.
  * [worker_pool.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/jobs/worker_pool.go): comptadors atòmics (`submitted`, `fallbacks`, `panics`), `Stats() WorkerPoolStats` i logs `slog.Error`/`slog.Warn`.
  * [errors.go](file:///Users/eric.zapater/Developer/trainee/backend/internal/handlers/errors.go): `respondInternalError` ara emet `slog.Error("internal_error", ...)` amb `request_id`, `method`, `path`, `public_msg` i `error`.
  * [main.go](file:///Users/eric.zapater/Developer/trainee/backend/cmd/server/main.go): inicialització de `logger` i `metricsReg`, substitució de `gin.Default()` per `gin.New()` + `gin.Recovery()` + `RequestID()` + `GinMiddleware(logger)` + `SecurityHeaders()` + `CORS()`, registre de `GET /metrics` i `GET /api/metrics`, `uptime_seconds` a `/health` i `/api/health`, i logs estructurats d'arrencada/aturada.
* **Nota de desplegament:** Wave 19 (juntament amb el desplegable d'usuari a `Navbar`) ja s'ha desplegat a `origin/pre` (`a6f8301`).

---

### 6.19 Wave 20 — Bloc 3: Tancament de `FE-07` (`FinanceAdminPage` TanStack Query + `a11y` `<label>`)
* **Factory de claus estesa:** actualitzats [queryKeys.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/lib/queryKeys.ts) i [queryKeys.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/lib/queryKeys.test.ts) amb `graella(mes)`, `report(start, end, mode)`, `cashflow(horizonDies, inclouEndarrerits)`, `dynamicCashflow(pastMonths, futureMonths)` i `liquidacio(mes, mode)`.
* **Migració completa de [FinanceAdminPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/FinanceAdminPage.tsx) a TanStack Query:**
  * 9 `useQuery` dedicats (`masters`, `factures`, `compres`, `despeses`, `report`, `cashflow`, `dynamicCashflow`, `liquidacio`, `graella`) amb `enabled` per pestanya i constants estables `EMPTY_*`.
  * Eliminats `useEffect`, `useRef` (`graellaMesRef`, `liquidacioMesRef`, `liquidacioModeRef`), `setLoading` i totes les funcions manuals `load*`, substituïdes per `invalidateQueries` (i `setQueryData` per actualitzacions immediates de fila a `handleChangeFacturaEntrenador` / `handleToggleFacturaLiquidada` i setters `setConfig`/`setClients` compatibles amb `FinanceConfigTab`).
  * Estat `graellaOverrides` derivat amb `useMemo` per `graellaMes` (sense efectes de sincronització) i banner d'error inline amb reintent per a la pestanya activa.
* **Accessibilitat (`358 → 0` `<label>` sense associar a 37 fitxers `.tsx`):**
  * **313** etiquetes directes i **8** dins `<div className="relative">` (amb icona) associades amb parelles úniques `htmlFor`/`id` (IDs dinàmics `${idx}` al bucle `modalitats.map` de [ClubSortidesManagerPage.tsx](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/pages/ClubSortidesManagerPage.tsx)).
  * **37** capçaleres visuals sobre grups de ràdio, components personalitzats (`FormTagsInput`) o text de lectura convertides de `<label>` a `<span>` preservant exactament les classes Tailwind.
  * Auditoria final verificada: **`324` IDs estàtics únics, `0` duplicats, `0` `htmlFor` orfes**.
  * Nou guardrail permanent a CI: [labels.test.ts](file:///Users/eric.zapater/Developer/trainee/frontend-pre/src/a11y/labels.test.ts) (`// @vitest-environment node`).
* **Nota de desplegament:** Waves 20 i 21 es despleguen conjuntament a `origin/pre`.

---

### 6.20 Wave 21 — Bloc 4: Resiliència SRE (Nginx DNS + Deploy immutable amb rollback + Backups R2)
* **Nginx DNS dinàmic (`resolver 127.0.0.11`):**
  * Actualitzats [frontend-pre/nginx.conf](file:///Users/eric.zapater/Developer/trainee/frontend-pre/nginx.conf) i [frontend/nginx.conf](file:///Users/eric.zapater/Developer/trainee/frontend/nginx.conf) amb `resolver 127.0.0.11 valid=30s ipv6=off;`, `resolver_timeout 5s;` i `set $backend_upstream http://...; proxy_pass $backend_upstream;` (sense path final per preservar `/api/...` i query string intactes), evitant `502 Bad Gateway` en reiniciar el backend.
* **Desplegament immutable `sha-<short>` + rollback automàtic:**
  * Parametritzades les imatges a [docker-compose.pre.yml](file:///Users/eric.zapater/Developer/trainee/docker-compose.pre.yml) i [docker-compose.yml](file:///Users/eric.zapater/Developer/trainee/docker-compose.yml) amb `:${IMAGE_TAG:-latest}`.
  * Actualitzat [deploy.yml](file:///Users/eric.zapater/Developer/trainee/.github/workflows/deploy.yml) (tant `pre` com `pro`) per exportar el tag exacte `sha-<short>` des del job de build, desar `.last_good_tag` al VPS, verificar `http://127.0.0.1:8080/health` fins a 40 s (`20 × 2 s`) dins del contenidor backend i fer **rollback automàtic** al tag anterior si falla (mostrant els últims 60 logs i retornant `exit 1` perquè RawCraft Monitor registri `FAILED`).
* **Backups xifrats de PostgreSQL cap a Cloudflare R2:**
  * Creat [backup_postgres_r2.sh](file:///Users/eric.zapater/Developer/trainee/scripts/backup_postgres_r2.sh): `pg_dump -Fc --no-owner --no-privileges`, xifrat obligatori (`age` o `openssl enc -aes-256-cbc -pbkdf2 -iter 600000`), checksum `.sha256`, còpia diària (+ setmanal en diumenge) a R2 i poda automàtica (`14` dies / `60` dies).
  * Creat [restore_postgres_r2.sh](file:///Users/eric.zapater/Developer/trainee/scripts/restore_postgres_r2.sh): descàrrega de R2 o fitxer local, verificació `.sha256`, desxifrat, mode segur `--verify-only` (`pg_restore --list`) i restauració explícita amb `--target-db <db> --i-know-what-i-am-doing`.
  * Creat runbook [BACKUP_AND_RESTORE_R2.md](file:///Users/eric.zapater/Developer/trainee/docs/BACKUP_AND_RESTORE_R2.md).

---

## 7. Matriu de Verificació Actualitzada (Wave 21)

| Comprovació | Comanda | Resultat verificat |
|---|---|---|
| Go static analysis *(Wave 19)* | `cd backend && go vet ./...` | ✅ Exit `0` (0 avisos) |
| Backend tests + race detector *(Wave 19)* | `cd backend && go test -race -count=1 ./...` | ✅ **10/10 paquets PASS** (`cmd/server`, `auth`, `handlers`, `jobs`, `middleware`, `observability`, `pdf`, `store` incl. `wellness_test.go`, `uploader`, `webpush`) |
| Backend server build `-mod=readonly` *(Wave 19)* | `cd backend && CGO_ENABLED=0 go build -mod=readonly -buildvcs=false ./cmd/server` | ✅ Exit `0` |
| Auditoria `lib/pq` a `go.mod` *(Wave 15)* | `grep -n "lib/pq" backend/go.mod` | ✅ **0 coincidències** (migrat a `pgx/v5`) |
| Auditoria goroutines crues a `handlers/` *(Wave 15)* | `grep -rn "go func(" backend/internal/handlers/` | ✅ **0 en handlers de negoci** (només fallback `async.go`) |
| Auditoria fuites `500` a `handlers/` *(Wave 14)* | `grep -rn "StatusInternalServerError.*err\.Error()"` / `fmt\.Sprintf` | ✅ **0 coincidències** |
| Auditoria `SyncAtletesToFinClients` en `GET` *(Wave 14)* | `grep -rn "SyncAtletesToFinClients" backend/internal/store/` | ✅ **0 crides dins lectures `GET`** |
| Auditoria SQL `::text = ANY` i `TO_CHAR` *(Wave 12)* | `grep -rn "::text = ANY"` / `grep -rn "TO_CHAR([^)]*'YYYY-MM')"` | ✅ **0 `::text = ANY`**; **0 `WHERE TO_CHAR(..., 'YYYY-MM')` s/ paràmetre** |
| Auditoria `rows.Err()` a `internal/store/` *(Wave 4)* | Script Python sobre tots els `for <var>.Next()` | ✅ **0 bucles sense `rows.Err()`** |
| Auditoria `window.confirm` / `alert` *(Wave 15)* | `grep -rn -E "\b(window\.)?(confirm\|alert)\(" frontend-pre/src/ --exclude="*.test.*"` | ✅ **0 coincidències** |
| Auditoria `<label>` / `htmlFor` *(Wave 20 — CI)* | `src/a11y/labels.test.ts` + script d'unicitat d'IDs | ✅ **0 `<label>` sense associar**, **`324` IDs únics**, **0 duplicats**, **0 orfes** |
| Sintaxi scripts backup/restore *(Wave 21)* | `bash -n scripts/backup_postgres_r2.sh scripts/restore_postgres_r2.sh` | ✅ Exit `0` |
| Validació YAML Compose & CD *(Wave 21)* | `ruby -ryaml` sobre `deploy.yml`, `docker-compose.yml`, `docker-compose.pre.yml` | ✅ Exit `0` |
| ESLint estricte `frontend-pre` *(Wave 21 — CI)* | `npm --prefix frontend-pre run lint -- --max-warnings=0` | ✅ Exit `0` — **0 errors, 0 warnings** |
| Auditoria `eslint-disable` `frontend-pre` *(Wave 20)* | `rg -n "eslint-disable" frontend-pre/src` | ✅ **0 coincidències** |
| Frontend PRE unit tests *(Wave 21)* | `npm --prefix frontend-pre run test` | ✅ **10/10 fitxers, 33/33 tests PASS** (`vitest run`) |
| Frontend PRE typecheck & build *(Wave 20)* | `npm --prefix frontend-pre run build` | ✅ Exit `0`, **0 errors TS**, entry **`index` 399.42 kB (124.44 kB gz)**, `FinanceAdminPage` `349.64 kB (54.79 kB gz)`, `AcademiaManagerPage` `48.60 kB (10.75 kB gz)` *(0 avisos >500 kB)* |

### Pendent fora d'aquesta sessió (Operador / VPS)
* Configurar `METRICS_TOKEN` a `.env.backend` (PRE/PRO) i connectar amb **RawCraft Monitor**.
* Activar `/etc/trainee-backup.env` + cron diari seguint [BACKUP_AND_RESTORE_R2.md](file:///Users/eric.zapater/Developer/trainee/docs/BACKUP_AND_RESTORE_R2.md).
* Checklist manual de seguretat (rotar contrasenya PostgreSQL, verificar `JWT_SECRET` ≥ 32 chars a PRO, `git rm --cached -r backend/uploads`, revisar `es_administracio` a `/admin`).
* Ajornats de moment: `USER` no-root a Docker i jubilació futura de `frontend/` (Vue).
* Nota menor `backend/go.mod`: un cop tinguis xarxa al host, pots executar `cd backend && go mod tidy` per promoure els 7 mòduls directes que encara estan marcats `// indirect`.
