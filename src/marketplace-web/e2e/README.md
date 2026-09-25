# Staging Smoke / E2E suite (Playwright)

Această suită rulează după fiecare deployment pe **Staging** și validează că aplicația
deployată este complet funcțională:

1. **Golden path** — se navighează la `STAGING_URL`, se face login cu un cont de test și
   se verifică că aplicația se încarcă fără erori în consolă (`e2e/golden-path.spec.ts`).
2. **Integrare externă SEAP + PostgreSQL** — se rulează importul on-demand **Caută în SEAP**
   din panoul embedded de căutare asistată AI (`app-seap-match-assistant`, montat întotdeauna
   pe `/seap/tenders`) și se așteaptă nota de finalizare; dacă platforma live a returnat
   potriviri, „tabelul" de rezultate trebuie să afișeze **măcar un card**. Asta confirmă
   conectivitatea reală a serverului către e-licitatie.ro (SEAP) și citirea din baza
   PostgreSQL (`e2e/seap-search.spec.ts`).

   > **Notă (Group 3 Part 2):** editorul de criterii („Coduri CPV" / „Județe") și controlul
   > „Perioadă" + „Caută în SEAP" trăiesc **în interiorul panoului AI** — nu mai există blocul
   > colapsat „Filtre SEAP" de deschis. Chips-urile sunt editabile doar când panoul își afișează
   > editorul de criterii (preview AI sau fallback „AI indisponibil"), ceea ce un smoke test nu
   > poate forța pe un Staging sănătos, deci testul rulează importul cu criteriile deja active ale
   > contului (preferințele SEAP salvate, dacă există).

## Variabile de mediu obligatorii

| Variabilă | Descriere | Exemplu |
|---|---|---|
| `STAGING_URL` | URL-ul de bază al aplicației Staging | `http://3.64.174.227:8081` |
| `E2E_TEST_EMAIL` | E-mailul contului de test din Staging | `smoke@compaspot.test` |
| `E2E_TEST_PASSWORD` | Parola contului de test din Staging | `…` |

`playwright.config.ts` eșuează imediat cu un mesaj clar dacă vreuna lipsește.

## Instalare

```bash
pnpm install            # instalează @playwright/test (devDependency)
pnpm run test:e2e:install   # descarcă browserul Chromium (doar prima dată / pe runner-ul CI)
```

## Rulare

```bash
# PowerShell (Windows)
$env:STAGING_URL = 'http://3.64.174.227:8081'
$env:E2E_TEST_EMAIL = 'smoke@compaspot.test'
$env:E2E_TEST_PASSWORD = '<parola>'
pnpm run test:e2e:staging

# bash / GitHub Actions
STAGING_URL="http://3.64.174.227:8081" \
E2E_TEST_EMAIL="smoke@compaspot.test" \
E2E_TEST_PASSWORD="<parola>" \
pnpm run test:e2e:staging
```

Scriptul din `package.json` este pur `playwright test --config=playwright.config.ts`;
environment-ul de Staging este țintit prin `STAGING_URL` + credențialele de test.

## Prerechizite pe Staging

- **Cont de test autentificat** pe Staging. Testul SEAP rulează importul live cu criteriile deja
  active ale contului (preferințele SEAP salvate, dacă există); fără potriviri pe platforma live
  testul validează tot conectivitatea + citirea din PostgreSQL, dar nu și randarea cardurilor.
- **Căutarea live în SEAP** trebuie să ajungă la `https://e-licitatie.ro` din containerul
  API (config `Seap__BaseUrl`, implicit corect la deploy) — fără un fallback local.
- Pagina `/seap/tenders` necesită autentificare; API-ul `GET /api/v1/seap/tenders` nu este
  gate-uit pe feature flags, deci golden-path-ul funcționează indiferent de `SeapIngestionEnabled`.

## Integrarea în deploy

`.github/workflows/deploy.yml` conține un pas `Run Staging smoke tests (Playwright E2E)`
care rulează suita doar când `inputs.environment == 'staging'`, folosind portul 8081
deschis temporar către IP-ul runner-ului. Credențialele contului de test trebuie definite
ca GitHub **secrets**: `E2E_TEST_EMAIL` și `E2E_TEST_PASSWORD`.

## Artefacte

Rezultatele apar în consolă (`list` reporter) și într-un raport HTML local
(`playwright-report/`, ignorat în git). Pe eșec se rețin screenshot + video.
