# Work Log

Hronološki pregled urađenog posla po datumima.

---

## 2026-12-20
- **Feature: Portal Change Password**
  - Backend: `POST /api/portal/change-password` — zaštićen `tenantAuth` middleware-om
  - Service: `tenantUserService.changePassword()` — bcrypt compare + hash, `updatePassword()` setuje `password_changed_at`
  - Validacija: oba polja required, string type check, min 8 / max 128 chars na oba passworda
  - Error handling: 401 za pogrešan current password, 404 za obrisanog korisnika, 400 za validaciju
  - Session invalidation: `password_changed_at` → `tenant-auth` middleware odbija stare tokene (iat check)
  - Dedicated `changePasswordRateLimiter` (10 pokušaja / 15 min) — konzistentno sa ostalim password endpointima
  - Frontend: `PortalChangePasswordComponent` — standalone komponenta sa 3 polja (current, new, confirm)
  - Form validacija: min length, passwords match, disabled button dok nije validno
  - Success state → "Password changed. Please log in again." + "Go to Login" (logout + redirect)
  - Error state: 401 → "Current password is incorrect", ostalo → generic poruka
  - `PortalService.changePassword()` HTTP metod (camelCase → snake_case mapping)
  - Ruta: `/portal/change-password` (zaštićena `portalGuard`-om preko parent route-a)
  - Navbar: "Change Password" dugme pre Logout-a
  - Testovi: 11 backend (auth, validation, error paths, boundary), 11 frontend (form, states, errors)
  - Ukupno: 1653 backend, 673 frontend
- **Feature: Media Storage monitoring na admin dashboard-u**
  - Backend: `GET /api/media-storage/stats` (globalni pregled svih tenanata) i `GET /api/media-storage/tenant/:id` (per-tenant usage)
  - Oba endpointa zaštićena `adminAuth` middleware-om (tenanti nemaju pristup)
  - UUID validacija na tenant ID parametru, verifikacija da tenant postoji (404 ako ne)
  - Novi repository metodi: `getUsagePerTenant()` (JOIN tenants + media_attachments), `getTenantAttachmentCount()`
  - Dashboard (`/dashboard`): nova kartica "Media Storage" — progress bar sa ukupnom globalnom potrošnjom (MB used / global limit), top 5 tenanata po potrošnji sa mini progress barovima
  - Tenant Detail (`/tenants/:id`): nova kartica "Media Storage" — per-tenant usage/quota progress bar, attachment count, warn boja kad >80%
  - Prikaz bez kvote: "X MB used (no limit)" kad je `media_storage_quota_mb` null
  - Frontend tipovi: `MediaStorageStats`, `MediaStorageTenantUsage`, `MediaUsage`
  - `TenantService`: `getMediaStorageStats()` i `getMediaUsage()` metodi
  - Testovi: 15 novih repository testova, 11 novih route testova (auth, UUID validacija, tenant not found, error handling), 7 novih dashboard testova, 4 nova tenant-detail testa
  - Ukupno: 1653 backend (77 suites), 650 frontend
- **Feature: Media Storage Quota polje u tenant formi**
  - `media_storage_quota_mb` input u tenant edit/create formi (10-10000 MB, null za unlimited)
  - Default `null` (unlimited) — konzistentno sa hint tekstom "Leave empty for unlimited"
  - Payload builder: `Number()` coercion, empty/null → `null`
  - `loadTenant` patchValue sa `?? null` fallback
  - Dodat tip u `CreateTenantInput` interfejs (type safety fix)
- **Feature: Prikaz allocated vs unallocated storage na dashboard-u**
  - "Allocated: X MB across N tenants (Y MB unallocated)" na Media Storage kartici
  - `getAllocatedMb()` i `getTenantCountWithQuota()` helper metodi
  - `Math.max(0, ...)` guard za slučaj over-provisioned kvota (sprečava negativan prikaz)
- **Fix: 3 review issue-a**
  - `CreateTenantInput` — dodat `media_storage_quota_mb` za TypeScript type safety
  - Dashboard — `Math.max(0, ...)` za negativan unallocated prikaz
  - Tenant form — default promenjen sa `100` na `null` (unlimited)
- Testovi: 10 novih tenant-form testova, 2 nova dashboard testa
  - Ukupno: 1653 backend (77 suites), 661 frontend

## 2026-12-16
- **Feature: Media auto-eskalacija sa konfigurabilnom porukom (sva 3 kanala)**
  - Kad `auto_escalate_media=true` i Chatwoot konfigurisan → media opis se šalje agentu, korisnik dobija potvrdu
  - Kad `auto_escalate_media=false` ili nema Chatwoot → korisnik dobija konfigurabilnu poruku (`media_response_message`)
  - Nova kolona `media_response_message` (per-tenant, max 1000 chars, admin dashboard textarea)
  - Platform-specifični media helperi: Viber (picture/file/video/audio), Telegram (photo/document/video/audio/voice), WhatsApp (image/document/video/audio)
  - Telegram `getFileUrl()` metod za resolving file URL-a preko Bot API
  - Novi `media-handler.ts` — centralni handler za sve platforme
  - Conversation status awareness: `human_active`/`pending_human` → forward media agentu bez bot odgovora
  - Novi eskalacioni tip: `media_escalation` (DB CHECK constraint + TypeScript type)
  - **Bezbednost:**
    - Telegram bot token sanitizacija na izvoru (controller) — raw token nikad ne napušta controller
    - `sanitizeMediaUrl()` kao drugi sloj zaštite pre DB upisa i Chatwoot slanja
    - `sanitizeFileName()` — stripuje HTML tagove i truncira na 200 chars (anti-XSS)
  - **Error handling:**
    - `forwardMediaToChatwoot` try/catch — Chatwoot greška ne ubija handler
    - Telegram `getFileUrl` try/catch — API failure ne gubi media poruku
    - Outgoing `[AI Bot]` poruka u Chatwoot da agent vidi šta je bot rekao korisniku
  - Migracija: `028_add_media_response_message.sql`
  - Testovi: 1496 backend (71 suite), 639 frontend — 25 novih media-handler testova + platform helper testovi
  - Admin dashboard: `media_response_message` textarea (prikazuje se kad je `auto_escalate_media` isključen)

## 2026-12-15
- **Feature: WhatsApp Cloud API integracija (četvrti messaging kanal)**
  - Webhook: `GET/POST /api/whatsapp/webhook` — Meta challenge-response + prijem poruka
  - Tenant routing po `phone_number_id` iz payload metadata (jedan webhook URL za sve tenante)
  - WhatsApp service: slanje poruka preko Graph API v21.0
  - HMAC-SHA256 signature verifikacija dolaznih webhook-ova
  - Enkripcija `whatsapp_access_token` (BYTEA), `whatsapp_phone_number_id` plaintext
  - Platform routing u Chatwoot controller i agent timeout listener
  - Admin dashboard: WhatsApp Phone Number ID + Access Token polja u tenant formi
  - Migracija: `027_add_whatsapp_support.sql` (kolone + unique partial index)
  - Env: `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` (app-level, ne per-tenant)
  - Test endpoint: `POST /api/whatsapp/test-message` (admin-only)
  - Testovi: 1420 backend (70 suites), 102 tenant-form frontend testova
  - **Setup instrukcije:**
    1. U `.env` na serveru dodati `WHATSAPP_VERIFY_TOKEN` i `WHATSAPP_APP_SECRET`
    2. Restartovati app kontejner (`docker compose restart app`)
    3. U admin dashboardu za tenanta uneti WhatsApp Phone Number ID i Access Token
    4. U Meta Developer Dashboard → WhatsApp → Configuration:
       - Webhook URL: `https://app.tellvivo.com/api/whatsapp/webhook`
       - Verify token: vrednost iz `WHATSAPP_VERIFY_TOKEN`
       - Subscribovati na `messages` polje
    5. Poslati test poruku na WhatsApp broj → AI odgovara
- **Feature: Hard-delete za eskalacije (single + bulk)**
  - Backend: `deleteById` i `deleteResolved` u repository/service
  - Admin rute: `DELETE /api/tenants/:id/escalations/:eid` i `DELETE /api/tenants/:id/escalations/resolved`
  - Portal rute: `DELETE /api/portal/escalations/:eid` i `DELETE /api/portal/escalations/resolved`
  - Frontend: delete dugme po eskalaciji, "Delete All Resolved" bulk akcija sa confirm dialogom
  - Obe komponente (admin + portal) sa reload liste i statistika nakon brisanja
  - Testovi: ~45 novih (backend repo/service/routes + frontend services/components)
- **Fix: Web widget eskalacija slala hardkodiranu poruku umesto tenant custom poruke**
  - `handleOffHours` i `handleAIFirstMode` sada koriste `web_escalation_message` za web platformu
  - Handover keyword već koristio custom poruku, sada sva tri scenarija konzistentna
- Fix: PostgreSQL password desinhronizacija nakon image upgrade-a

## 2026-12-13
- **Feature: Self-service Forgot Password za portal korisnike**
  - Backend: `POST /api/portal/forgot-password` i `POST /api/portal/reset-password` endpointi
  - Email servis (Nodemailer, Gmail SMTP, TLS enforcement)
  - Crypto-random token sa SHA-256 hash u DB, atomic consumption, 1h expiry, single-use
  - Session invalidation: `password_changed_at` kolona + JWT `iat` check u tenant-auth middleware
  - Odbijanje tokena bez `iat` claim-a (defense-in-depth)
  - Separate rate limiteri po endpointu, per-email cooldown, token rollback na email failure
  - Frontend: Forgot Password i Reset Password stranice (Angular 19)
  - Slug validacija, generic error poruke, `Location.replaceState` za URL stripping
  - DB migracije: 024 (reset token kolone), 025 (unique index), 026 (password_changed_at)
- **Security fix: Login token stored before verification**
  - Admin login token se čuva u localStorage tek nakon uspešne verifikacije
  - Double-submit guard dodat na oba login metoda (admin + tenant)
- Testovi: 1339 backend, 601 frontend

## 2026-12-12
- Ažuriran `plan-phaze-2.txt` sa statusima implementiranih stavki (1-5 ✅, tema ⏭)
- Dodati novi backlog stavke 6-9 (password reset, profile, user management, deactivation)
- Fix: Chatwoot SMTP — dodati `SMTP_DOMAIN` i `SMTP_OPENSSL_VERIFY_MODE` u docker-compose
- Fix: PostgreSQL password desinhronizacija — resetovan password u bazi
- Rezultat: Chatwoot Forgot Password radi, mail stiže u inbox

## 2026-12-11
- Fix: Socket disconnect race condition — web chat poruke se gubile
- Fix: AI eskalacija — forsirano pozivanje `escalate_to_human` kad nema rezultata pretrage
- Upgrade: Chatwoot v4.0.2 → v4.5.0 (real-time WebSocket fixes)
- Feature: Stem-based search za RestAPIConnector (srpski jezik, deklinacije)
- Fix: SMTP config za Chatwoot email delivery

## 2026-12-10
- Feature: KB entry dialog direktno sa escalations stranice
- Feature: Type filter za Knowledge Base entries
- Fix: KB dialog koristio razlog eskalacije umesto korisničke poruke
- Feature: KB entries vidljive AI-ju nakon `search_database` poziva
- Poboljšan KB search (5000 char limit)

## 2026-12-09
- Security: Uklonjeni javni portovi za Redis i PostgreSQL

## 2026-12-08
- **Faza 12: Tenant Portal** — JWT auth, dual-mode login (admin/tenant), role-based pristup
- Fix: AI halucinacija na biznis pitanja — forsiran `tool_choice: 'required'`
- Fix: Code-level guard za prazne search rezultate
- Fix: Results-only guard — AI ne dopunjava iz opšteg znanja
- Fix: Admin build na produkciji (devDependencies u npm ci)
- Config: JWT_SECRET u docker-compose i env validation

## 2026-12-07
- **Faza 11: Escalation tracking, Knowledge Base, Analytics**
  - Escalations modul (logovanje, grupisanje, statistike)
  - Knowledge Base (CRUD API, AI integracija, portal UI)
  - Analytics dashboard (konverzacije, AI uspešnost, eskalacije)

## 2026-12-06
- Feature: Konfigurabilan widget bottom offset per tenant
- Deploy: Widget build step dodat u `deploy.sh`
- Fix: Deploy script koristi default docker-compose.yml
- Config: Executable permission na deploy.sh
- Docs: Deploy instrukcije u CLAUDE.md

## 2026-12-04
- Fix: Web chat pada u Human-First mode zbog stale tenant cache-a
- Feature: Connector opisi uvek uključeni u AI search tool
- Fix: Form field spacing u tenant form komponenti
- Feature: Klikabilni URL-ovi u web chat widget porukama
- Config: CHATWOOT_WEBHOOK_SECRET env varijabla u app kontejner
- Feature: Stemming za Google Sheets search (srpske deklinacije)
- Testovi: Edge case testovi za stemming search
- Config: Nginx servis dodat u docker-compose.yml

## 2026-12-03
- **Web Chat Widget kanal (Faza 11)**
  - WebSocket-based real-time chat
  - CORS headers za public API
  - Web-specific tenant settings (timeout + escalation message)
- Fix: Human-First mode resetovao `ai_active` status na svaku poruku
- Config: DB credentials kao env variables u docker-compose.yml

## 2026-12-02
- Fix: Cross-tenant message delivery u Chatwoot webhook-u

## 2026-12-01
- Fix: Agent delete — potpuno brisanje korisnika iz Chatwoot account-a
- Fix: Chatwoot webhook provisioning — secret uključen u URL

## 2026-11-30
- Fix: Konverzacija zaglavljna u `human_active` nakon agent resolve
- Config: Chatwoot SMTP config i separate Nginx server blokovi

## 2026-11-27
- Fix: Trust proxy setting za Express iza Nginx-a
- Fix: Browser autofill na password poljima u tenant formi
- Fix: Token kolone promenjene iz VARCHAR u BYTEA (enkripcija)
- Feature: Query parameter secret za Chatwoot webhook auth
- Fix: Conversation status cache — invalidacija Redis-a pri promeni statusa

## 2026-11-26
- Feature: AI credit limits sistem — per-tenant kontrola potrošnje

## 2026-11-25
- Fix: Dockerfile — OOM tokom builda (memory limit 2048MB, tsup --no-dts)
- Fix: Conversation test — nedostajući `reopen_count` u test helper-u

## 2026-11-24
- Config: Chatwoot WebSocket support, webhook rate limiting, env dokumentacija
- Config: Deploy script — Chatwoot health check, env validation

## 2026-11-21
- Feature: Reopen limit za konverzacije
- Feature: Private message filter
- Feature: Chatwoot reopen logika
- Fix: Dev environment podešavanja

## 2026-11-19
- Fix: Status badge vidljivost
- Feature: AI search sa diacritics podrškom (č, ć, š, ž, đ)
- **Security hardening** — popravljeno 34 audit issue-a, deploy konfiguracije
- Testovi: Frontend testovi za security promene (write-only tokens, model cleanup, login validation)

## 2026-11-13
- Fix: Chatwoot provisioning password — garantovani specijalni karakteri

## 2026-11-12
- **Faza 10: Multi-Connector** — više izvora podataka po tenantu, dinamički AI tool, connector CRUD
- Feature: Data retention, Chatwoot conversation reuse, Docker improvements
- Feature: Auto-provisioning Chatwoot account pri kreiranju tenanta

## 2026-11-06
- Feature: REST API connector sa write-only credentials i poboljšani AI prompts
- Config: Chatwoot Docker servisi, error handling i resilience

## 2026-11-05
- **Faza 9: Dual Conversation Modes** — AI-First / Human-First, session reset, escalation tool
- Feature: Per-tenant OpenAI API key i model konfiguracija
- Config: PostgreSQL i Redis portovi za lokalni development

## 2026-11-04
- **Faza 5: Telegram podrška** — platform-agnostična arhitektura
- **Faza 6: CI/CD** — GitHub Actions pipeline (build, test, Docker verify)
- **Faza 7: Admin Dashboard** — Angular 19 SPA, 130 testova
- **Faza 8: Agent Management** — konfigurabilan timeout, agent CRUD API
- Feature: OpenAI API Key i Model polja u tenant formi
- Fix: CI — DTS generacija preskočena (OOM), upgrade na Node 22
- Fix: Null check za viber_auth_token u signature middleware

## 2026-11-03
- **Faza 1: Multi-tenant osnova** — tenant store, webhook receiver, Chatwoot setup
- **Faza 2: AI integracija** — OpenAI, database abstraction, anti-halucinacija
- **Faza 3: Biznis logika** — radno vreme, human handover, agent timeout
- **Faza 4: Onboarding automatizacija** — health checks, CLI tooling
- Docker containerization i smoke test
