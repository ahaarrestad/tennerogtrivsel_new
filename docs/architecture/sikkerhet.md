# Arkitektur: Sikkerhet

## DOMPurify og innerHTML

All HTML som settes via `innerHTML` og som inneholder bruker- eller CMS-generert innhold, SKAL saniteres med DOMPurify. **DOMPurify fjerner alle inline event-handlere** (f.eks. `onclick="..."`). Event-lyttere MÅ derfor alltid knyttes programmatisk etter at `innerHTML` er satt — aldri som attributter i template-strenger.

```js
// Feil – onclick strippes av DOMPurify og har ingen effekt:
inner.innerHTML = DOMPurify.sanitize(`<div onclick="doSomething()">...</div>`);

// Riktig – knytt lyttere programmatisk etterpå:
inner.innerHTML = DOMPurify.sanitize(html);
inner.querySelectorAll('.my-btn').forEach(btn => {
    btn.addEventListener('click', () => doSomething());
});
```

Det gjelder også HTML som **ikke** går gjennom DOMPurify, og statisk markup i `.astro`-filer: CSP-en
(`script-src` med hasher, uten `'unsafe-hashes'`) blokkerer alle inline handlere i prod. De feiler stille
— knappen gjør bare ingenting. Lukkeknapp i `<dialog>`: bruk `<form method="dialog"><button>`.
ESLint-regelen `no-restricted-syntax` (i `eslint.config.js`) stopper `on…=` i strenger i `src/scripts/`,
og E2E-testen i `tests/admin.spec.ts` sjekker at `/admin` ikke har `[onclick]`. Merk at CI kjører E2E mot
`astro preview` uten CSP-header, så en klikk-test alene fanger ikke dette der.

I node-miljø (Vitest) finnes ingen DOM, så DOMPurify må mockes i testfiler:
```js
vi.mock('dompurify', () => ({ default: { sanitize: vi.fn(html => html) } }));
```

## Sikkerhetsheadere — sannhetskilde og deployment

**Sannhetskilde:** `src/utils/security-headers.ts` eksporterer `CSP`-strengen og `SECURITY_HEADERS`-objektet med alle navn/verdier.

**Hvor headerne settes:**

| Miljø | Mekanisme | Henter fra |
|-------|-----------|------------|
| Lokal dev (`npm run dev`) | Astro middleware (`src/middleware.ts`) | `SECURITY_HEADERS` |
| `astro preview` (CI E2E) | Ingen — Astro statisk-modus kjører ikke middleware i preview | — |
| Test (`test2.aarrestad.com`) | CloudFront Response Headers Policy | Manuelt kopiert fra `SECURITY_HEADERS` |
| Prod (`tennerogtrivsel.no`) | CloudFront Response Headers Policy | Automatisk oppdatert via CI (update-cloudfront-csp.mjs) |

CSP inkluderer `blob:` i `connect-src` for å støtte thumbnail-forhåndsvisning (blob-URLer fra `getDriveImageBlob()`) i admin-panelet.

### Konfigurering av CloudFront Response Headers Policy

Følg denne prosedyren ved første oppsett, og hver gang `SECURITY_HEADERS` endres i koden.

**Forutsetninger:**
- AWS Console-tilgang til CloudFront-distribusjonene
- Innholdet i `src/utils/security-headers.ts` for å lime inn verdier

**Steg 1 — Opprett policy:**

1. AWS Console → **CloudFront → Policies → Response headers policies → Create response headers policy**
2. Navn: `tot-security-headers` (eller annet beskrivende)
3. **Custom headers** — Legg til alle disse:

   | Header name | Value | Override |
   |-------------|-------|----------|
   | `Content-Security-Policy` | (lim inn `CSP`-konstant fra `security-headers.ts`, alt på én linje, semikolon-separert) | ✅ Yes |
   | `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | ✅ Yes |
   | `X-Content-Type-Options` | `nosniff` | ✅ Yes |
   | `X-Frame-Options` | `DENY` | ✅ Yes |
   | `Referrer-Policy` | `strict-origin-when-cross-origin` | ✅ Yes |
   | `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | ✅ Yes |
   | `Cross-Origin-Resource-Policy` | `same-origin` | ✅ Yes |
   | `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), interest-cohort=()` | ✅ Yes |

   **NB:** Selv om AWS har egne felter under "Security headers" for HSTS, X-Content-Type-Options, X-Frame-Options og Referrer-Policy, anbefales det å bruke **Custom headers** for alle for å holde CSP-strengen og resten i samme tabell — enklere å vedlikeholde.

4. Lagre policy.

**Steg 2 — Knytt policy til TEST-distribusjonen først:**

1. CloudFront → **Distributions → (test2.aarrestad.com-distribusjonen) → Behaviors**
2. Velg behavior med Path Pattern `*` (default) → **Edit**
3. Under **Response headers policy** velg `tot-security-headers`
4. Save changes
5. Vent 5–15 min på CloudFront-deploy (status: «Deploying» → «Enabled»)

**Steg 3 — Verifiser test:**

```bash
curl -I https://test2.aarrestad.com/
```

Forventet utdrag:

```
HTTP/2 200
content-security-policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://apis.google.com ...
strict-transport-security: max-age=63072000; includeSubDomains; preload
x-content-type-options: nosniff
x-frame-options: DENY
referrer-policy: strict-origin-when-cross-origin
cross-origin-opener-policy: same-origin-allow-popups
cross-origin-resource-policy: same-origin
permissions-policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
```

I nettleser (DevTools-konsoll åpen):
- `https://test2.aarrestad.com/` — laster, ingen røde CSP-violations
- `https://test2.aarrestad.com/kontakt` — kart vises, kontaktskjema fungerer
- `https://test2.aarrestad.com/admin` — Google OAuth-popup åpnes og fullfører login

**Steg 4 — Hvis test OK, knytt samme policy til PROD-distribusjonen:**

Gjenta Steg 2 for prod-distribusjonen (den med `CLOUDFRONT_DISTRIBUTION_ID_PROD`). Verifiser med `curl -I https://tennerogtrivsel.no/`.

**Steg 5 — Hvis noe knekker (test eller prod):**

Rollback tar sekunder:
1. CloudFront → Distributions → (relevant distribusjon) → Behaviors → Edit `*`
2. Sett **Response headers policy** til `None` (eller en tidligere AWS-managed policy)
3. Save changes
4. Etter 1–2 min er CSP-headeren borte og siden fungerer som før

Identifiser feilen (typisk: en CDN-host som mangler i `script-src` eller `style-src`), oppdater `SECURITY_HEADERS` i koden, deploy, gjenta Steg 1–4.

### Hvorfor ikke IaC?

Repoet har ingen Terraform/CDK i dag. Innføring for ett enkelt CloudFront-objekt gir liten gevinst. Konfigurasjonen er gjenopprettelig manuelt via prosedyren over — alle verdier finnes i `src/utils/security-headers.ts` slik at policy-en kan rekonstrueres.

### Automatisk CSP-oppdatering i CI

Hele CSP-strengen i CloudFront-policyen erstattes automatisk ved hver deploy.
`scripts/generate-csp-hashes.mjs` skanner `dist/**/*.html` for inline `<script>`-blokker og
skriver SHA256-hashene til `src/generated/csp-hashes.json`. Deretter oppdaterer
`scripts/update-cloudfront-csp.mjs` CSP-en i to faser rundt S3-synken:

1. **Fase 1 (`--merge`), før S3-synk:** CSP-en får både de gamle hashene fra policyen og de
   nye fra bygget. Både gammel og ny HTML er da lovlig mens synken og invalideringen pågår.
   Er alle nye hasher allerede med, gjør steget ingenting.
2. **Vent (`--wait-for`):** poller forsiden med HEAD til CSP-en med de nye hashene er ute
   (maks 5 min, deretter advarsel). Én forespørsel treffer én edge, så vinduet blir mindre,
   men lukkes ikke garantert.
3. S3-synk og invalidering av `/*`. Deploy venter med `aws cloudfront wait
   invalidation-completed` til invalideringen er ferdig.
4. **Fase 2 (ingen flagg):** CSP-en bygges på nytt med bare hashene fra bygget pluss GAPI. De
   gamle hashene forsvinner når gammel HTML er ute av edge-cachen.

Deploy-jobben har `concurrency: deploy-prod`, så to deploys (push og Drive-dispatch) kan ikke
blande fasene sine. Feiler en deploy mellom fasene, blir de gamle hashene liggende til neste
vellykkede deploy. De tilhørte scripts som var lovlige rett før. CSP-en sjekkes mot
CloudFronts grense på 1783 tegn før noe skrives. Hoper gamle hasher seg opp så fletting går
over grensen, dropper fase 1 de gamle med en `::warning::` i stedet for å feile — ellers ville
alle senere deploys låse seg. Manuell opprydding: `node scripts/update-cloudfront-csp.mjs`
(fase 2) etter en build med `generate-csp-hashes`.

**Den committede `csp-hashes.json` trenger ikke være i synk.** Deploy, `dev:secure` og
`dev:secure:fixtures` regenererer hashene fra bygget selv. Fila leses ellers bare av
middlewaren i vanlig `npm run dev` og av `setup-response-headers-policy.mjs`. Det fantes
tidligere en CI-port som krevde synk, men den stoppet bot-PR-er (Astro-oppdateringer endrer
inline-skript) uten å beskytte noe. Endres fila lokalt etter `dev:secure`, committes den
sammen med neste vanlige endring.

**Tillitsgrensen er bygget.** Deploy hasher og tillater alle inline-scripts i `dist`, så alt
som skriver til `dist` under bygget — avhengigheter og Drive-innhold — er implisitt betrodd.
CSP-en beskytter mot injeksjon i nettleseren, ikke i bygget. Kontrollene mot ondsinnede
avhengigheter er `npm audit`, Dependabot-cooldown, signaturverifisering og at
major-oppdateringer ikke auto-merges.

**Forutsetninger:**
- GitHub secret `CLOUDFRONT_CSP_POLICY_ID` — ID-en til Response Headers Policy (ikke distribusjons-ID).
  Finn den i AWS Console → CloudFront → Policies → Response headers policies → klikk policy → kopier ID fra URL.
- Deploy-jobbens IAM-bruker (`githubTestDeploy`, inline-policy `CICDDeploy`) må ha:
  - `cloudfront:GetResponseHeadersPolicy`
  - `cloudfront:UpdateResponseHeadersPolicy`
  - `cloudfront:GetInvalidation` (for `wait invalidation-completed`)

**Lokal oppdatering** (vanlig `npm run dev` etter Astro-oppgradering eller endring av inline-skript):
```bash
npm run build:ci && npm run generate-csp-hashes
```

### Dev/preview-merknad

`astro preview` kjører ikke middleware (statisk eksport). E2E-tester via Playwright (`npm run preview`) ser derfor ikke security-headerne. Dekning er istedet:
- Unit-tester på `src/middleware.ts` verifiserer at riktige verdier settes
- `tests/csp-check.spec.ts` fanger CSP-violations i konsoll. Den er ekskludert med `testIgnore` i `playwright.config.ts`, så den må fjernes midlertidig derfra før `npx playwright test csp-check --project=chromium` (mot `dev:secure`) finner den
- Curl-verifisering mot test/prod-distribusjon er den ekte E2E-sjekken

## CloudFront tile-proxy (GDPR)

Karttiles serveres via CloudFront-proxy (`/tiles/*`) for å **begrense** hva som når tredjepart. Besøkende kontakter kun eget domene, og User-Agent, Accept-Language, cookies og klientens egen `Referer` når aldri CARTO. **Men IP-en gjør det ved cache-miss:** mot et custom origin legger CloudFront selv på `X-Forwarded-For` med viewer-IP-en. Det kan ikke slås av — en origin request policy styrer *viewer*-headere, mens denne genereres av CloudFront. Proxyen er altså en dataminimering, ikke en eliminering, og [personvernerklæringen](../../src/pages/personvern.astro) sier det samme.

**Tile-kilde:** CartoDB Voyager (`basemaps.cartocdn.com/rastertiles/voyager/`). **Origin er Fastly, ikke CARTO selv** — `basemaps.cartocdn.com` er en CNAME til `j.sni.global.fastly.net`. Ved cache-miss hos oss går forespørselen (med `X-Forwarded-For`) til en Fastly-edge, i praksis Oslo eller Frankfurt. Bommer den, går forespørselen til Fastlys egen shield i Ashburn (`x-served-by: cache-iad-*-IAD`) — altså allerede da til USA — og først når shielden også bommer, treffer den CARTOs origin i US-East (`x-origin-server: bm-us-east-*`). Fastly er dermed en mottaker i kjeden på linje med CARTO, og personvernerklæringen navngir begge. Tidligere ble `tile.openstreetmap.org` brukt, men OSM blokkerer CDN-proxying (krever unik User-Agent og Referer-header, se [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/)).

**Arkitektur:**
- **Prod:** CloudFront behavior `/tiles/*` → origin `basemaps.cartocdn.com` med CloudFront Function som omskriver `/tiles/{z}/{x}/{y}.png` til `/rastertiles/voyager/{z}/{x}/{y}.png` og setter `?key=`
- **Dev:** Vite dev server proxy i `astro.config.mjs` gjør det samme lokalt
- **Nettleser-cache:** CARTO sender `max-age=15552000` (180 dager). Viewer-response-funksjonen `tiles-browser-cache` overstyrer den til `public, max-age=86400` mot nettleseren på `200` og `304` (304 må med — CloudFront sender cache-objektets headere ved revalidering). Edge-cachen styres fortsatt av CARTOs header. Funksjonen deployes automatisk, men virker først når den er manuelt tilknyttet `/tiles/*`-behavioren (se `aws-infrastruktur.md`) — gjort i test og prod 2026-09-25. Uten funksjonen blir en dårlig tile liggende i nettleseren i et halvt år, og CloudFront-invalidering når ikke nettleserne. Den er en egen funksjon, ikke en response headers policy, fordi en behavior bare kan ha én policy og en kopi av `tot-security-headers` ikke ville blitt oppdatert av CSP-synken.
- **Leaflet:** Tile URL er `/tiles/{z}/{x}/{y}.png?v=2` (relativ path, fungerer i begge miljøer). `v` er cache-busting mot nettleseren: nettleseren holder en tile i maks ett døgn (se over), men tiles hentet før `tiles-browser-cache` ble tatt i bruk har 180 dager. Bump `v` for å tvinge ny henting umiddelbart — men **først etter** at edge er invalidert og verifisert ren: `v` inngår ikke i cache-nøkkelen, så en bump mens CloudFront fortsatt har en dårlig tile gir nettleserne det samme dårlige objektet på ny URL. Parameteren forwardes ikke til origin (`carto-tiles-key-forward` slipper kun `key` gjennom). Bumpet til `2` 2026-09-25 etter vannmerke-episoden.

### CARTO API-nøkkel (`CARTO_API_KEY`)

CARTO innførte nøkkelkrav for `basemaps.cartocdn.com` i slutten av august 2026. Uten `?key=`
leveres tiles med et diagonalt «API KEY REQUIRED»-vannmerke — men fortsatt som `200 OK` med
gyldig `image/png` i normal størrelse. Degraderingen er altså **usynlig for status, type og
størrelse**; kun innholdet avslører den. Uptime-sjekken fanger den ved å sammenligne med CARTO
uten nøkkel, se [Overvåking av kart-tiles](#overvåking-av-kart-tiles).

Nøkkelen håndteres som en hemmelighet og finnes aldri i git eller i klient-JS:

| Sted | Hva |
|------|-----|
| GitHub repository secret | `CARTO_API_KEY` — sannhetskilden |
| `scripts/cloudfront-strip-tiles-prefix.js` | Placeholderen `__CARTO_API_KEY__` (det er dette som ligger i git) |
| `scripts/setup-cloudfront-functions.mjs` | `injectCartoKey()` bytter ut placeholderen i minnet rett før opplasting. Kildefila i git røres aldri. Den injiserte koden må innom disk fordi `aws --function-code fileb://` krever en sti — den skrives 0600 i en `mkdtempSync`-katalog og slettes i en `finally` |
| `.github/workflows/deploy.yml` | Sender secreten som `env` til steget «Deploy CloudFront Functions» |
| `.env` (gitignorert) | Lokal utvikling. `astro.config.mjs` leser den via `loadEnv` og legger `?key=` på dev-proxyen |

**Deploy feiler høylytt uten nøkkel.** Finner `injectCartoKey()` placeholderen mens
`CARTO_API_KEY` er tom, kastes det og deployen stopper. Alternativet — å laste opp en funksjon
som sender en tom `key` — ville gitt vannmerkede tiles uten at noe annet slo ut.

Klienten ser aldri nøkkelen: nettleseren ber om same-origin-URL-en `/tiles/...`, og `key` settes
først i CloudFront-funksjonen på viewer-request.

**Access logging må forbli av — eller nøkkelen må roteres ut av loggene.** Standard CloudFront
access logging skriver query-strengen til feltet `cs-uri-query`. Siden funksjonen setter `key` på
viewer-request, ville den injiserte nøkkelen havnet i klartekst i loggbøtta på S3 for hver eneste
tile-forespørsel. Logging er per i dag deaktivert (`Logging.Enabled: false`) på begge
distribusjoner, så dette er ikke et problem i dag — men slås logging på senere, må `/tiles/*`
enten unntas eller nøkkelen behandles som eksponert.

**Rotering:** ny nøkkel på [carto.com/basemaps/apikey](https://carto.com/basemaps/apikey/),
oppdater GitHub-secreten, kjør deploy. Nøkkelen ligger i klartekst i den deployede
funksjonskoden og er dermed synlig for alle med AWS-tilgang — akseptert, da det er samme
tillitsnivå som AWS-kontoen selv, og nøkkelen er gratis.

**CloudFront-gotchas:**
- `Host` er reservert header — kan ikke settes som custom origin header. CloudFront sender automatisk origin-domenet som Host så lenge Origin Request Policy ikke videresender Host fra viewer.
- CloudFront videresender hele URL-pathen til origin. CloudFront Function må omskrive `/tiles`-prefix til `/rastertiles/voyager`.
- **Cache-policy og origin request policy er to ulike ting.** `/tiles/*` bruker `Managed-CachingOptimized`, som har `QueryStringBehavior: none` — den styrer cache-nøkkelen, men *også* at ingen query-parametere når origin. En `key` satt av funksjonen ville derfor blitt strippet. Løsningen er origin request policy `carto-tiles-key-forward` (`f6aa3531-3882-45d0-97a7-8400b29263fb`), som forwarder query-parameteren `key` og headeren `Referer`. Cache-policyen står urørt, så `key` holdes utenfor cache-nøkkelen og vi beholder ett cachet objekt per tile.
- **`Referer` settes av funksjonen, ikke av klienten — dette er en sikkerhetsmekanisme, ikke en detalj.** CARTO håndhever nøkkelens domenerestriksjon på `Referer`, mens cache-nøkkelen for `/tiles/*` kun er pathen. Ville vi videresendt klientens egen `Referer`, ville den vært den eneste variable inputen som når origin — og samtidig usynlig for cachen. Hvem som helst kunne da hotlinket `https://www.tennerogtrivsel.no/tiles/…` fra et fremmed domene, fått et vannmerket `200 OK` fra CARTO, og fått det cachet i **180 dager for alle ekte besøkende**. Funksjonen setter derfor `request.headers.referer` selv. **Rå `Host` er ikke nok:** CloudFront validerer riktignok `Host` mot distribusjonens aliaser, men prod har seks (`tennerogtrivsel.no/.net/.com` med og uten `www`) pluss `d19b7g2frcrx6i.cloudfront.net`, og kun det kanoniske domenet registreres på nøkkelen — så klienten kunne fortsatt valgt et uregistrert alias og forgiftet cachen. www-redirecten redder oss ikke, fordi `/tiles/*` har `strip-tiles-prefix` knyttet til seg og CloudFront tillater kun én viewer-request-funksjon per behavior (verifisert: `https://tennerogtrivsel.com/tiles/…` gir `200` med tile, ikke `301`). Funksjonen mapper derfor `Host` til én av to konstanter: en `Host` som står i test-distribusjonens aliasliste (`test2`/`test3.aarrestad.com`) gir testdomenet, alt annet gir `https://www.tennerogtrivsel.no/`. Sammenligningen er eksakt likhet, ikke delstreng — en `indexOf('aarrestad.com')` ville også slått til på `aarrestad.com.angriper.example` (CodeQL `js/incomplete-url-substring-sanitization`). Verdien som sendes til CARTO er dermed alltid en konstant, aldri klientens streng, og nye aliaser gir ingen stille regresjon. Bonus: klientens `Referer` er full side-URL (same-origin + `Referrer-Policy: strict-origin-when-cross-origin`), så det å overskrive den hindrer også at hver besøkendes side-URL lekker til CARTO — jf. hele begrunnelsen for proxyen.
- **Cache-levetiden er 180 dager, ikke cache-policyens 24 t.** `Managed-CachingOptimized` har `DefaultTTL` 86400 s, men den gjelder kun når origin ikke sender cache-headere. CARTO sender `Cache-Control: public,max-age=15552000` (180 dager), og siden det ligger under policyens `MaxTTL` på ett år, er det origin som vinner. Origin-headeren er verifisert mot prod 2026-09-08: `curl -sI https://www.tennerogtrivsel.no/tiles/16/33811/19401.png` → `cache-control: public,max-age=15552000`, `x-cache: Hit from cloudfront`. (Curl-en viser headeren CloudFront sender videre, ikke edge-retensjonen — konklusjonen hviler på policy-semantikken over.) Dette er grunnen til at en forgiftet eller vannmerket tile er alvorlig: den blir liggende et halvt år, ikke et døgn.
- `Referer` står likevel i origin request policyens whitelist. Uten whitelisting filtreres headeren bort før origin, også når det er funksjonen som har satt den — samme mekanisme som for `key`.

- **Rekkefølgen mellom policy og funksjon er sikkerhetskritisk.** Origin request policyen
  videresender `Referer` til en tredjepart. Knyttes den på mens en eldre versjon av
  `strip-tiles-prefix` er live — en som ikke overskriver `Referer` — sendes klientens egen
  header videre, og den er full side-URL (same-origin subresource under
  `strict-origin-when-cross-origin`). Da lekker hver besøkendes side-URL til CARTO, altså
  nøyaktig det `/tiles/*`-proxyen finnes for å hindre. **Deploy alltid funksjonen først, og
  knytt policyen på etterpå.** Skal policyen fjernes igjen, gjør det i motsatt rekkefølge.
- **Domenerestriksjon på nøkkelen er per 2026-09-08 ikke slått på.** Verifisert: samme tile med gyldig nøkkel gir byte-identisk svar med `Referer: https://ondsinnet-side.example/` og med vårt eget domene. Restriksjonen kan skrus på hos CARTO uten at noe går i stykker — men *bare* fordi funksjonen normaliserer `Referer` selv, og *bare* hvis `www.tennerogtrivsel.no`, `test2.aarrestad.com` og `localhost` er registrert på nøkkelen. Det er de eneste tre verdiene som kan nå CARTO.
- Policyen er knyttet til `/tiles/*` på **begge** distribusjoner: prod `E9Z51DQB2K1G4` og test `E2WXX7ZUR5NNP3`. Endringen er gjort manuelt via AWS CLI, jf. «Hvorfor ikke IaC?».

### Overvåking av kart-tiles

`uptime-check.yml` kjører `scripts/check-prod-content.mjs` hver time (når forsiden svarer). For
kartet gjør den to ting:

- **T1 – tilen leveres:** klinikkens z17-tile og én tilfeldig tile (se under) hentes via
  `/tiles/*` og må være `200`, `image/png`, gyldig PNG og 256×256.
- **T3 – nøkkelen virker:** den tilfeldige tilen hentes også direkte fra CARTO **uten** nøkkel.
  Er svaret fra proxyen byte-likt CARTOs nøkkelløse svar, er det vannmerket vi får, og det blir
  et funn i `uptime`-issuen. Rettes ved å rotere nøkkelen (se over) og invalidere `/tiles/*`.

**Hvorfor en tilfeldig tile:** edge-cachen holder tiles i 180 dager (se gotchas over). En fast tile
ville vært cachet fra før og testet en gammel tilstand — et brudd på nøkkelen ville ikke vist seg
før cachen gikk ut. Scriptet trekker derfor en tilfeldig z17-tile rundt Stavanger (ca. 8 700
tiles) per kjøring. Hver kjøring cacher sin tile i 180 dager, så over tid treffer anslagsvis 8–40 %
av kjøringene en cachet tile — de fleste er fortsatt ucachet.

**«Ikke avgjort» er ikke et funn.** Svarer CloudFront med `x-cache: Hit`, sier sammenligningen
ingenting om nøkkelen nå, og feiler CARTO direkte, mangler fasiten. Begge blir et notat i
jobbsammendraget, ikke en issue. Ved `Miss` står «Nøkkelsjekken OK» i sammendraget. Ulempen: blir
sjekken *alltid* «ikke avgjort» (f.eks. fordi CARTO blokkerer GitHub-runnere på direktehentingen),
er det bare synlig i jobbsammendraget. Står det ikke «Nøkkelsjekken OK» i noen av de siste
kjøringene, se på notatene.

**Begrensning:** dårlige tiles som *allerede* ligger i edge-cachen fanges ikke — sjekken ser bare
nye hentinger. Pikselanalyse er bevisst utelatt.

Samme script sjekker at innholdet fra Drive/Sheets ikke har blitt stille tomt: tjenester på
forsiden (og at første tjenesteside svarer), tannleger med bilder og uten «Bilde mangler»,
bilder i galleriet (uten «Bilde mangler») og at prislisten ikke er tom. Se
`docs/designs/archive/2026-10-15-stille-degradering.md` for bakgrunnen.

**CSP:** `tile.openstreetmap.org` er fjernet fra `img-src` og `connect-src` — tiles lastes nå fra `'self'`. Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) er også fjernet — fontene er self-hosted.

## CSP-verifisering

`tests/csp-check.spec.ts` verifiserer CSP-brudd på tvers av nøkkelsider. Kjør ved endringer i `src/middleware.ts` (se `/security-audit`-skill).

## Tilgangskontroll (admin)

Admin-panelet bruker Google Drive-deling som tilgangsmodell. Brukeren autentiserer seg via Google OAuth, og `enforceAccessControl()` i `admin-dashboard.js` sjekker hvilke Google Drive-ressurser (mapper/sheets) brukeren har tilgang til.

**Modul-ressurs-mapping:**

| Modul | Krever tilgang til | Logikk |
|-------|-------------------|--------|
| Innstillinger | `SHEET_ID` | Enkel sjekk |
| Tjenester | `TJENESTER_FOLDER` | Enkel sjekk |
| Meldinger | `MELDINGER_FOLDER` | Enkel sjekk |
| Tannleger | `TANNLEGER_FOLDER` + `SHEET_ID` | Begge må være tilgjengelige |
| Bilder | `SHEET_ID` + `BILDER_FOLDER` | Begge må være tilgjengelige (fallback til kun `SHEET_ID` hvis `BILDER_FOLDER` ikke er konfigurert) |

- Kort vises (`display: flex`) eller skjules (`display: none`) basert på tilgangssjekk
- Hvis brukeren ikke har tilgang til noen ressurser, logges de ut og sendes til `/?access_denied=true`
- Tom config (ingen ressurs-IDer) utløser **ikke** utlogging — `ids.length === 0` håndteres separat
- Selve tilgangskontrollen skjer via Google Drive API (`gapi.client.drive.files.get`) — 403 = ingen tilgang

**Nøkkelfiler:** `admin-dashboard.js` (`enforceAccessControl`), `admin-client.js` (`checkAccess`, `checkMultipleAccess`), `admin-init.js` (`handleAuth`)

## HTML-escaping og programmatisk verdi-setting

Admin-editor-moduler bruker to teknikker for å hindre HTML-injeksjon fra Sheets/Drive-data:

1. **Programmatisk verdi-setting** for skjemaelementer (input, textarea): Render tomt skjema, sett verdier med `.value = data` etter innerHTML. Dette unngår HTML-parsing helt.
2. **`escapeHtml()`** for preview-tekst (h3, p, span): Escaper `<`, `>`, `"` og `&`.

```js
// Mønster for editor-skjemaer:
inner.innerHTML = `<input id="edit-name" value="">`;
document.getElementById('edit-name').value = data.name; // Sikkert

// Mønster for preview/lister:
`<h3>${escapeHtml(data.name)}</h3>`
```

**Berørte filer:** `admin-module-tannleger.js`, `admin-module-meldinger.js`, `admin-module-tjenester.js`, `admin-module-settings.js`, `admin-gallery.js`

**Referanse-implementasjon:** `admin-module-bilder.js` — bruker DOMPurify.sanitize() + programmatisk verdi-setting.

### JSON-LD

`SchemaOrg.astro` skriver JSON-LD med `set:html`, og innholdet kommer fra Drive/Sheets (titler, ingresser, tannlegebeskrivelser). Det serialiseres derfor med `serializeJsonLd()` i `buildSchema.ts`, som escaper `<` til `<`. Da kan ikke en tekst som `</script>` avslutte taggen, og JSON-en er fortsatt gyldig. JSON-LD-scriptene er ikke kjørbare, så de er unntatt fra CSP-hashingen i `scripts/generate-csp-hashes.mjs`.

## Filopplastings-validering

`uploadImage()` i `admin-client.js` validerer:
- **MIME-type**: Kun `image/jpeg`, `image/png`, `image/webp` aksepteres
- **Filstørrelse**: Maks 10 MB

Kaller (`admin-gallery.js`) har allerede try/catch med `showToast` — feilmeldinger propagerer.

## Subresource Integrity (SRI)

EasyMDE, Flatpickr og Font Awesome er bundlet via npm og Vite — ingen CDN-`<script>`- eller `<link>`-tagger i `admin/index.astro`. SRI-beskyttelse for disse pakkene ivaretas av npm-registryets pakke-integritet (lockfile + `npm audit signatures` i CI) fremfor browser-SRI.

## Supply-chain kontroller

### Dependabot cooldown og auto-merge-policy

Auto-merge av Dependabot-PR-er fungerer trygt kun fordi vi har en **cooldown**-periode som filtrerer ut versjoner som er for nye til at community har oppdaget kompromittering.

**Cooldown-innstillinger (`.github/dependabot.yml`):**

| Type | Cooldown |
|------|----------|
| Patch-oppdateringer | 3 dager |
| Minor-oppdateringer | 7 dager |
| Major-oppdateringer | 30 dager |

**Rasjonale for 7/3/30 dager:** Undersøkelser av supply-chain-angrep (typosquats, kompromitterte publisher-kontoer, malicious postinstall-scripts) viser at ~80–90 % fanges innen én uke av community-rapportering, socket.dev-skanning og npm-audit. 3 dager for patch er tilstrekkelig da patch-versjoner sjelden inneholder breaking changes og risikoen for silent injeksjon er lavest. 30 dager for major gir tilstrekkelig tid til community-verifisering og vi krever uansett manuell review for major-bumps. Sjeldne lange-løp-angrep (som event-stream i 2018, aktiv i ~2 måneder) er en akseptert restrisiko — de kan ikke stoppes med cooldown alene.

**To flyter — én per PR-type:**

| Flyt | Cooldown | Auto-merge | Manuell review |
|------|----------|------------|----------------|
| `version-updates` (patch/minor) | 3–7 dager | Ja, etter alle CI-sjekker er grønne og CodeQL ikke har funnet nye high/critical | Nei |
| `version-updates` (major) | 30 dager | Nei | Ja — flagges med assignee/reviewer |
| `security-updates` (CVE via GHSA, patch) | Ingen | Ja, etter alle CI-sjekker er grønne og CodeQL ikke har funnet nye high/critical | Nei |
| `security-updates` (CVE via GHSA, minor/major) | Ingen | Nei | Ja — flagges med assignee/reviewer |

**Cooldown er et supplement, ikke en erstatning.** CI-sjekker (`npm audit signatures`, unit-/E2E-tester, `npm audit --audit-level=critical`) skal passere før auto-merge fyrer. Cooldown beskytter mot ukjente angrep i nye versjoner; audit-sjekker og tester beskytter mot kjente (signaturbrudd, regresjoner).

**PR-porten er `ci-ok`, ikke `build`.** Rulesettet på main krever status-sjekken `ci-ok` (job i `deploy.yml`), som feiler med mindre unit-tests, e2e-tests, lint og type-check alle er `success`. `build` hoppes over på `pull_request`, og en overhoppet jobb teller som *bestått* for en påkrevd sjekk — fram til oktober 2026 var `build` den påkrevde sjekken, så auto-merge ventet i praksis ikke på testene.

#### CodeQL-porten

Rulesettet «Status Checks» (id 11887929, konfigurert i GitHub under Settings → Rules — ikke i repoet) har siden oktober 2026 også regelen «Require code scanning results»:

```json
{"type": "code_scanning", "parameters": {"code_scanning_tools": [
  {"tool": "CodeQL", "security_alerts_threshold": "high_or_higher", "alerts_threshold": "errors"}]}}
```

- **Blokkerer:** en PR som innfører en CodeQL-alert med sikkerhetsalvorlighet high eller critical, eller en ikke-sikkerhetsalert på nivå `error`. Medium/low slipper gjennom. Regelen blokkerer også mens analysen pågår og når CodeQL ikke har rapportert, så `gh pr merge --auto` (alle auto-merge-stiene) venter på den. Bakgrunn: PR #456 ble auto-merget og deployet med en high-alert før fiksen i #457.
- **Dekker ikke:** kun CodeQL er påkrevd verktøy. osv-scanner laster opp til code scanning bare fra `scheduled-audit.yml` på main og ville blokkert alle PR-er; osv- og Dependabot-alerts håndteres av scheduled-audit og Dependabot. Ifølge GitHub-docs teller bare alerts der *alle* linjene ligger i PR-diffen (ikke testet empirisk) — en ny dataflyt der kilden er endret, men sinken ligger i uendret kode, blokkerer ikke.
- **To lag:** rulesettet (build + ci-ok + code scanning) og den eldre klassiske branch protection (unit-tests, e2e-tests, build; strict). Begge må være oppfylt.
- **Uverifisert:** GitHub krever resultater for både commiten og ref-en som oppdateres. En feilet CodeQL-kjøring på main kan derfor tenkes å blokkere alle PR-er — kjør CodeQL på main på nytt.
- **Falsk positiv:** Security → Code scanning → alerten → «Dismiss alert» med grunn «False positive», «Used in tests» eller «Won't fix», og alltid en kommentar som forklarer hvorfor. PR-en går da fra `BLOCKED` til `CLEAN` uten ny push.
- **Nødopplåsing** (f.eks. CodeQL-utfall hos GitHub og en hastefiks): Settings → Rules → «Status Checks» → fjern code scanning-regelen, eller sett enforcement til «Evaluate». Husk å sette den tilbake.
- **Varsling:** en blokkert PR er ellers stille. `stuck-pr-watch.yml` (se under) åpner en `pr-stuck`-issue når en auto-merge-PR ikke er merget innen 6 timer. Det fanger også en codeql-action-bump som får nye spørringer og blir blokkert, og en CodeQL-analyse som henger (job-timeout 30 min).

**Security-splitting i `dependabot-auto-merge.yml`:** Security-PR-er kjennes på `dependency-group` fra `dependabot/fetch-metadata` — gruppene heter `*security-updates` i `dependabot.yml`. `alert-state` er også sjekket, men er alltid tom uten `alert-lookup: true` og en token med tilgang til Dependabot-alerts; fram til oktober 2026 var den eneste sjekk, så security-PR-er på minor ble auto-merget uten flagging. Auto-merge kjøres for version-updates når `update-type != 'version-update:semver-major'`, og for security-PR-er kun når `update-type == 'version-update:semver-patch'`. En patch-fiks for en kjent CVE er lav risiko, og å la den vente på manuell review holder sårbarheten åpen lenger. Security-PR-er på minor/major flagges for manuell review.

### Selvhelende drift: audit-fiks, oppetidssjekk og fastlåste PR-er

Målet er at siden holder seg trygg uten at noen må følge med. Fire planlagte workflows gir bare lyd når noe faktisk krever et menneske — som en issue med `@ahaarrestad`-omtale (gir varsel):

| Workflow | Når | Gjør selv | Issue (etikett) |
|----------|-----|-----------|-----------------|
| `scheduled-audit.yml` | Daglig 06:00 UTC | Jobben `selvheling` kjører hver dag: `npm audit fix` og en målrettet `npm update` for pakker OSV flagger (rot + lambda, bare lockfilene). Høy/kritisk rettes straks; lav/medium bare med versjoner eldre enn 7 dager. Verifiserer med `npm ci` + audit og åpner PR fra `auto/npm-audit-fix` med auto-merge. CI og CodeQL-porten avgjør om den merges. Venter en fiks på cooldownen, er kjøringen grønn med en advarsel og datoen fiksen blir aktuell. Detaljer under. | `security-audit` («Sikkerhetsfunn — krever manuell fiks») — når et medium+ funn står igjen etter fiksforsøket (ingen fiks publisert, eller fiksen krever major-bump/override), eller når noe i kjeden feiler (skann, registry, `npm ci`, nedgradering). Nye funn i en åpen issue gir én kommentar. Lukkes automatisk når ingen funn krever handling. |
| `uptime-check.yml` | Hver time | Sjekker at forsiden gir 200 med riktig `<title>`, at sikkerhetsheaderne fra CloudFront finnes, at http/apex ender på `https://www…/`, og at TLS har ≥ 14 dager igjen. | `uptime` — ved første feil (dedupes mot åpne). Lukkes automatisk når sjekken er grønn. |
| `stuck-pr-watch.yml` | Hver 3. time, og etter hver PR-CI (`workflow_run`) | Finner åpne PR-er med auto-merge der `ci-ok` er ferdig og ikke grønn (varsles straks), eller der auto-merge har vært på i over 6 timer (normalt merges de på under 5 min): branchen er bak main (`BEHIND`), CodeQL-blokkering eller feilet analyse. | `pr-stuck` — én issue som lister PR-ene (dedupes mot åpne). Lukkes automatisk når ingen sitter fast. |
| `dependabot-rebase.yml` | Ved push til main, og hver time | Ved push: `@dependabot rebase` på Dependabot-PR-er, update-branch på andre. Hver time: auto-merge-PR-er som fortsatt står `BEHIND` (og main er minst 30 min gammel) får nytt forsøk; har Dependabot ikke svart på to kommentarer siden head-commiten, oppdateres PR-en med update-branch (eskalering). Kommenterer og oppdaterer som PAT-eieren, fordi Dependabot ser ut til å ta kommandoer bare fra brukere med skrivetilgang, og en oppdatering med `GITHUB_TOKEN` ikke trigger CI. Eskaleringen er et bevisst unntak fra fiksen 2026-09-21 (ikke rebase Dependabot-PR-er med PAT): den gjelder bare når auto-merge allerede er på, så `fetch-metadata` ikke kan nekte det. Slås «Require approval of the most recent reviewable push» på i branch protection, stopper eskaleringen. | Ingen — `stuck-pr-watch.yml` varsler hvis PR-en likevel blir stående. |

**Kjente funn uten fiks:** `osv-scanner.toml` i roten er eneste unntaksliste. OSV-scanneren leser den med `--config` (gjelder alle lockfiler), og npm-auditen leser den via `.github/scripts/npm-audit-check.sh`, som teller høy/kritisk-advisories minus unntakene. Hvert unntak må ha `ignoreUntil = YYYY-MM-DD` og en `reason`. Uten dato feiler skriptet, så evige unntak er umulige. Når datoen passeres, varsler begge igjen. Unntak gjelder bare den planlagte auditen (OSV leser også `osv-scanner.toml` automatisk fra lockfilens katalog, så legges OSV inn i PR-CI, gjelder de der også). Deploy-gaten (`--audit-level=critical`) har ingen unntak.

Workflowene dedupes på etikett mot åpne issues, så et vedvarende problem gir én issue, ikke én per kjøring. `uptime-check.yml`, `stuck-pr-watch.yml` og `dependabot-rebase.yml` er grønne også når de finner feil — rød kjøring betyr at selve workflowen er ødelagt.

**Hvorfor `auto/npm-audit-fix` og ikke `review/**`:** `auto-pr.yml` lager PR for `review/**`-pusher, og ville kappløpt med workflowen. Pushen gjøres med `MY_GITHUB_PAT` fordi en push med `GITHUB_TOKEN` ikke trigger CI, og uten `ci-ok`-sjekken merges PR-en aldri.

**Ingen token under install-scripts:** `npm audit fix` og `npm update` kjøres med `--before` (cooldown), men høy/kritisk rettes med nyeste fiks, og den kan være timer gammel. Derfor kjøres alt med `--ignore-scripts`, checkouten har `persist-credentials: false`, og PAT-en brukes kun i selve push-kommandoen. Lockfila pushes bare hvis `npm ci` lykkes på den.

**Restrisiko:** GitHub skrur av planlagte workflows i offentlige repoer etter 60 dager uten aktivitet. Dependabot-merger holder repoet aktivt i dag; stopper de, må workflowene skrus på igjen under Actions.

### SHA-pinning av GitHub Actions

Alle eksterne actions i `.github/workflows/` er pinnet til full commit-SHA med versjonskомmentar:

```yaml
- uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd  # v6.0.2
```

**Hvorfor SHA og ikke tag:** En tag (`@v4`) kan flyttes av action-eieren til en annen commit uten varsel. En kompromittert publisher kan dermed injisere ondsinnet kode i CI-pipelinen — og hente ut alle hemmeligheter i `env`-blokken — uten at noe i repoet endres. SHA er immutabel.

**Dependabot holder SHA-pinnene oppdatert** via `package-ecosystem: github-actions` i `.github/dependabot.yml`. Dependabot oppretter PR med ny SHA + kommentar når en nyere versjon av en action er tilgjengelig. Samme cooldown-regler som for npm gjelder.

### npm-pakkesignatur-verifisering og audit-gate

To separate CI-sjekker i `deploy.yml` (kjøres i `e2e-tests`-, `build`- og `update-lambda`-jobbene):

```yaml
- name: Verify npm package signatures
  run: npm audit signatures

- name: Check for critical vulnerabilities
  run: npm audit --audit-level=critical
```

**`npm audit signatures`** verifiserer at alle installerte pakker er signert av npm-registryet med nøkkelen som matcher publisert metadata. Dette fanger pakkeforfalskning der innholdet er byttet ut uten å oppdatere registrert signatur.

**`npm audit --audit-level=critical`** feiler bygget ved kjente kritiske CVE-er i avhengighetstreet. Nivået er satt til `critical` (ikke `high`) for å unngå at hyppige `high`-CVE-er i dev-only transitive deps gjør CI flaky uten reell prod-impact. **Merk:** utdraget over er forenklet — gaten er betinget på `repository_dispatch`-stien, se neste avsnitt.

**Fork-PR-er får ingen audit-gate.** På `pull_request` hoppes `build` og `update-lambda` over, så `e2e-tests` er eneste gate der — og den har `github.event.pull_request.head.repo.fork != true`. En PR fra en fork passerer derfor uten audit. Uten praktisk betydning i dag (repoet tar ikke imot fork-PR-er), men verdt å vite før det eventuelt endres.

**Gaten er betinget på `repository_dispatch`-stien (fra 2026-09-15).** I `build`- og `update-lambda`-jobbene har steget:

```yaml
- name: Check for critical vulnerabilities
  id: audit
  continue-on-error: ${{ github.event_name == 'repository_dispatch' }}
  run: npm audit --audit-level=critical
```

**Merk:** også dette utdraget er forenklet. I `build` er `run` en to-linjers pipe som
`tee`-er rapporten til `$RUNNER_TEMP/audit.txt` og avslutter med `exit ${PIPESTATUS[0]}`.
`PIPESTATUS`-linjen er ikke kosmetikk: default-shellen er `bash -e` **uten** `pipefail`, så
uten den arver steget tee-ens exit 0, og gaten slutter å gate på alle stier. Kopier fra
`deploy.yml`, ikke herfra.

**Hvorfor:** `repository_dispatch: google_drive_update` er en ren innholdspublisering fra Drive. Lockfilen er da byte-identisk med den som allerede kjører i prod, så et funn er ikke handlingsbart i den kjøringen — å blokkere fjerner ingen sårbarhet fra prod, det hindrer bare redaktøren i å publisere innhold. Netto verdi av blokkeringen er negativ: prod er sårbar uansett, og i tillegg er CMS-en ute av drift. Den styrende regelen er at **en gate skal blokkere der funnet er handlingsbart i den kjøringen** — på `push` og `pull_request`, der avhengighetstreet faktisk kan endres, blokkerer gaten som før.

Utløsende hendelse: 2026-09-15 stoppet gaten en Drive-oppdatering på GHSA-26w7-cxv4-gfx2 (Astro RCE) uten at noe i repoet var endret — advisory-en var publisert etter forrige grønne kjøring.

**Funnet går ikke tapt.** Slår `continue-on-error` inn, skriver et oppfølgingssteg i `build` audit-utdataen til jobbsammendraget og oppretter en GitHub-issue med etiketten `sikkerhet-auto`. Dedupen er med vilje så enkel som mulig: finnes det alt en åpen issue med den etiketten, gjøres ingenting. Etikett og ikke tittel, fordi titler redigeres under triage og dedupen da ville brutt stille. Konsekvensen er at et nytt avvik som dukker opp mens issuen står åpen ikke får eget varsel — et bevisst bytte, for den som fikser auditen ser hele bildet uansett. Rapporten i issuen kommer fra `tee`-en i gaten (avkortet til 50 kB, trygt under GitHubs tak på 65 536 tegn), så den viser det gaten faktisk så. Steget har selv `continue-on-error: true` — det skal aldri kunne velte jobben det nettopp slapp gjennom. `build` har derfor jobbnivå-`permissions` med `issues: write`; merk at jobbnivå-`permissions` **erstatter** toppnivå-settet, så `contents: read` må gjentas der. Rapporteringen ligger kun i `build`: `update-lambda` auditerer samme lockfile i samme kjøring, så en issue til ville vært duplikatstøy.

**Vurdert og forkastet:** å hoppe over steget helt med `if: github.event_name != 'repository_dispatch'` (fjerner signalet), og å legge en rapporterings-jobb etter `deploy` som feiler ved funn (produserer bevisst røde main-kjøringer der alt gikk bra, og undergraver «rødt bygg = noe er galt»).

### PAT-rotering (`MY_GITHUB_PAT`)

`MY_GITHUB_PAT` brukes i `dependabot-auto-merge.yml`, `auto-pr.yml`, `dependabot-rebase.yml` og `scheduled-audit.yml`, fordi handlinger med standard `GITHUB_TOKEN` ikke trigger nye workflows (anti-loop-sikring) og Dependabot ikke tar imot kommandoer fra den. Bruk `grep -l 'secrets.MY_GITHUB_PAT' .github/workflows/*` for å se gjeldende liste ved rotering.

Update-branch med PAT-en virker også på PR-er som endrer workflow-filer: #472 (endret `codeql.yml`) ble oppdatert slik 2026-09-19.

**Gjeldende token-scope:** `Contents: read/write`, `Pull requests: write` — begrenset til dette repoet.

**Roteringsrutine:**
1. Gå til `github.com/settings/personal-access-tokens` → finn token → generer ny
2. Oppdater GitHub-secret `MY_GITHUB_PAT` i repoets Settings → Secrets and variables → Actions
3. Verifiser at neste Dependabot-PR auto-merges korrekt

Token bør roteres minst én gang i året, eller umiddelbart ved mistanke om lekkasje (se runbook `docs/runbooks/supply-chain-incident.md`).

### Kontinuerlig varsling — scheduled audit

Dependabot og CI-audit ved push dekker bare kjente CVE-er og nye avhengighetsversjoner. **Gapet:** en ny CVE for en pakke som allerede er installert oppdages ikke før neste push.

Frekvensen ble 2026-09-15 hevet fra ukentlig til **daglig**, samtidig som audit-gaten ble gjort betinget på dispatch-stien: alle gatene i `deploy.yml` står på `critical`, så et `high`-avvik fanges kun her og av Dependabot-alerten — som kommer innen timer, men ikke blokkerer noe. Ukentlig kadens gir opptil sju døgns forsinkelse i verste fall; daglig kutter det til ett. Observerte kjøringer tar under et halvt minutt.

**Men kadensen var ikke problemet 2026-09-15.** Den ukentlige kjøringen `34843733661` (2026-09-14 12:29 UTC) fanget GHSA-26w7-cxv4-gfx2 og feilet med «4 vulnerabilities (3 high, 1 critical)» ~32 timer før deployen ble blokkert. Signalet fantes; det nådde bare ingen som handlet på det, fordi en rød scheduled-kjøring gir en e-post og ikke en oppgave. Siden da oppretter workflowen en `security-audit`-issue når et funn krever handling (se under).

**Oppsettet (`scheduled-audit.yml`):**

| Komponent | Hva det gjør |
|-----------|--------------|
| `npm-audit` (jobb) | Teller høy/kritisk (minus unntak) i rotmappen og `lambda/kontakt-form-handler` og advarer ved funn. Informativ: avgjør ingenting, men blir rød hvis `npm audit` eller `osv-scanner.toml` er ugyldig. |
| `selvheling` (jobb) | Fiksforsøk, PR og issue — se tabellen under. Kjører OSV Scanner selv (Docker-imaget, pinnet på digest i `.github/scripts/osv-skann.sh`) for å skille funn (exit 1) fra feil (exit > 1). Beslutningene ligger i `scripts/audit-selvheling.mjs` (enhetstestet). |
| `close-issue` (jobb) | Lukker `security-audit`-issuen når `npm-audit` og `selvheling` er grønne og status er `ren` eller `venter`. |
| `osv-scan` (jobb) | Google OSV Scanner via reusable workflow med `fail-on-vuln: false`: laster bare opp SARIF til Security-fanen. Imaget i `osv-skann.sh` bumpes sammen med SHA-en her (Dependabot ser bare SHA-en). |

**Selvheling steg for steg:**

1. `npm audit fix --package-lock-only --ignore-scripts --before=<nå − 7 d>` i begge katalogene.
2. OSV-skann. For hver pakke som fortsatt flagges: `npm update <pakke> --before=<grense>`, der grensen er nå for høy/kritisk og nå − 7 d ellers. Bare innenfor package.json-rangene.
3. Nedgraderingsvakt: går en pakke bakover i versjon, pushes ingenting og status blir `feil`.
4. Nytt OSV-skann er fasiten. Per funn som står igjen:

| Funn som står igjen | Utfall |
|---------------------|--------|
| Lav | Ignoreres |
| Medium med fiks yngre enn 7 dager | `venter` — grønn kjøring, `::warning::` med datoen fiksen blir aktuell (første kjøring etter 7 dager) |
| Medium+ med eldre fiks (eller høy/kritisk uansett alder) | `varsle` — fiksen krever major-bump eller override |
| Medium+ uten publisert fiks | `varsle` — unntak i `osv-scanner.toml` eller vent på fiks |
| Skann, registry, `npm ci` eller `npm audit` feiler | `feil` — aldri `ren`, issuen lukkes ikke |

Alvor er det strengeste av CVSS (`max_severity`) og GitHubs nivå (det `npm audit` bruker), ellers medium. `varsle` og `feil` gir rød kjøring og issue. Issuen har en skjult markør (`<!-- audit-funn: … -->`) med funn-id-ene; den leses fra issue-teksten og workflowens egne kommentarer, så kommentarer fra andre kan ikke undertrykke varsler (issue-teksten sjekkes ikke for forfatter, men etiketten krever triage-tilgang). Endrede lockfiler pushes også ved `varsle` (delvis fiks er bedre enn ingen). «Ren» gjelder lockfila i PR-en; står PR-en fast, varsler `stuck-pr-watch.yml`.

**Kjente hull:**
- `npm audit fix` bruker cooldownen for alle nivåer; bare den målrettede `npm update` tar høy/kritisk straks. Krever fiksen en ny foreldrepakke yngre enn 7 dager, blir et høyt funn en issue i stedet for en PR.
- Feiler `npm-audit`-jobben (f.eks. `npm ci`) eller `osv-scan` (SARIF-opplasting), blir kjøringen rød uten issue, og `close-issue` hoppes over. Sjeldent; helsesjekken fanger den røde kjøringen.
- Feiler `npm update` (nettverk), står funnet igjen og varsles som «ikke innenfor package.json-rangene» — riktig rødt, men feil grunn. Se loggen.
- Slås ikke auto-merge på for PR-en, feiler jobben og åpner issue — ellers ville `stuck-pr-watch.yml` (som bare ser auto-merge-PR-er) aldri sett den.
- Timeout (15 min, f.eks. en hengende `npm update` eller `docker pull`) avbryter jobben: rød kjøring uten issue, og `close-issue` hoppes over.
- Blir lockfila uendret (f.eks. fordi Dependabot rettet main), lukkes ikke en gammel åpen `auto/npm-audit-fix`-PR. Den merges eller får konflikt, og konflikt fanges av `stuck-pr-watch.yml`.
- En ung fiks utenfor package.json-rangene gir `venter` til cooldownen er ute, og blir `varsle` først da.

**Nivåforskjell:** her teller høy/kritisk fra `npm audit` og medium+ fra OSV, mens `deploy.yml` bare stopper på `critical`. Scheduled-workflowen er et tidlig varslingssystem som retter selv; deploy.yml er den harde CI-gaten. Lav ignoreres for å holde støyen nede.

**Dependabot alerts og automated security fixes:** Verifisert aktivert via `gh api` (HTTP 204 og `{"enabled":true,"paused":false}`). Disse supplerer scheduled-audit ved å åpne PR-er automatisk ved kjente CVE-er i avhengigheter.

**OSV Scanner vs. npm audit:** OSV-databasen er bredere enn npm Advisory Database — fanger sårbarheter som ennå ikke er meldt inn til npm-registryet, og flagger også medium og lav. Før 2026-10-30 ga et OSV-funn bare en rød kjøring uten issue eller PR (qs, GHSA-6pq8-jhm2-2vcw); nå er OSV fasiten i `selvheling`. SARIF-resultater er synlige i GitHub Security-fanen.

**Kjent begrensning:** GitHub deaktiverer scheduled workflows etter 60 dager uten repo-aktivitet. For en statisk side som kan gå måneder uten push betyr dette at varslingen stilner uten varsel. Reaktiveres manuelt i Actions-fanen. Akseptert risiko gitt prosjektets størrelse.

## Drive API query-escaping

Alle Drive API `q`-strenger der verdier interpoleres bruker `escapeDriveQuery()` som escaper backslash og enkle anførselstegn. Dette beskytter mot query-injeksjon fra spesialtegn i filnavn eller mappe-IDer.

**Berørte filer:** `admin-drive.js` (klient-side), `sync-data.js` (server-side build-script)

## Path traversal-beskyttelse

`sync-data.js` bruker `assertSafePath()` for å validere at filstier fra Google Drive/Sheets holder seg innenfor forventet basemappe. Dette beskytter mot path traversal-angrep der et filnavn som `../../etc/passwd` kunne skrive til uforventede steder.

**Berørte funksjoner:** `syncTannleger`, `syncMarkdownCollection`, `syncGalleri`

## Silent login debounce

`silentLogin()` i `admin-auth.js` har en debounce-mekanisme som forhindrer samtidige token-forespørsler. Flagget `_silentLoginPending` settes til `true` ved kall og resettes ved `admin-auth-refreshed`/`admin-auth-failed`-events, eller via en 15-sekunders fallback-timeout.

## X-Robots-Tag: noindex på /admin

Admin-siden hindres fra indeksering på tre nivåer:
1. `<meta name="robots" content="noindex, nofollow">` i HTML (dekker alle crawlere)
2. `robots.txt Disallow: /admin` (advisory)
3. `X-Robots-Tag: noindex` HTTP-header satt av:
   - **Dev:** Astro middleware (`src/middleware.ts`) på paths som starter med `/admin`
   - **Prod:** CloudFront Function `tot-admin-noindex` (viewer-response trigger) koblet til default behavior

CloudFront Function deployes ved hvert CI-bygg via `scripts/setup-cloudfront-functions.mjs` (idempotent). Koden ligger i `scripts/cloudfront-admin-noindex.js`.

## OAuth-token storage og rememberMe-logikk

OAuth-access-token lagres alltid i `sessionStorage` — aldri i `localStorage`. Token lever kun så lenge fanen er åpen.

`localStorage` bruker kun ett nøkkel: `admin_remember_me = '1'` (boolsk flagg). Flagget settes ved innlogging med "Husk meg" avkrysset, og fjernes ved utlogging eller når "Husk meg" er unchecked.

**Cold start-logikk i `admin-init.js`:**
- Finnes `admin_remember_me`-flagget og `sessionStorage`-token mangler → kjør `silentLogin()` (usynlig GIS-flyt med `prompt: 'none'`)
- Lykkes silent login → innlogget uten popup
- Feiler silent login (Google-sesjon utløpt) → vis login-skjerm

**Expiry-margin:** `getStoredUser()` og `tryRestoreSession()` regner token som utløpt 5 min *før* Google-expiry (`Date.now() < expiry - 300000`). Dette reduserer vinduet for et stjålet token.

## PUBLIC_GOOGLE_API_KEY — klient-side API-nøkkel

`PUBLIC_GOOGLE_API_KEY` initialiserer Google API Client Library (gapi) i admin-panelet (`admin-auth.js:43`). Nøkkelen eksponeres i klient-side JavaScript (Astro `PUBLIC_`-prefix) og brukes til å laste **Drive v3** og **Sheets v4**.

**Gjeldende konfigurasjon (verifisert via gcloud 2026-08-28):**

Referrer-restriksjoner — 12 mønstre, prod bruker wildcards for subdomener:
```
https://*.tennerogtrivsel.no/*
https://tennerogtrivsel.no/*
https://*.tennerogtrivsel.net/*
https://tennerogtrivsel.net/*
https://*.tennerogtrivsel.com/*
https://tennerogtrivsel.com/*
https://test2.aarrestad.com/*
http://test2.aarrestad.com/*
https://test3.aarrestad.com/*
http://test3.aarrestad.com/*
http://localhost:4321/*
http://localhost:4322/*
```

API-restriksjoner (gjelder **nøkkelen** — hvilke tjenester den får kalle):
- `sheets.googleapis.com`
- `drive.googleapis.com`

**Kvotegrenser:** Settes per API under **Google Cloud Console → API-er og tjenester → Kvote og systemgrenser**, ikke per nøkkel. Google-defaults er tilstrekkelige for nåværende admin-bruksvolum (akseptert risiko — se tabellen under).

**Oppdatere restriksjoner (ved nye domener o.l.):**

```bash
# Finn nøkkelens ressursnavn:
KEY=$(gcloud api-keys list --project=tennerogtrivsel --format='value(name)')
# Alternativt: finn i Google Cloud Console → API-er og tjenester → Legitimasjon

gcloud api-keys update "$KEY" \
  --project=tennerogtrivsel \
  --allowed-referrers="<kommaseparert liste — se over for gjeldende>" \
  --api-target=service=sheets.googleapis.com \
  --api-target=service=drive.googleapis.com
```

**Verifisering** (erstatt `<NØKKEL>` med faktisk nøkkelverdi fra Google Cloud Console):

```bash
# Uten gyldig referrer skal svaret være 403:
curl "https://www.googleapis.com/drive/v3/files?key=<NØKKEL>" \
  -H "Referer: https://evil.com/"
# Forventet: {"error": {"code": 403, "message": "Requests from referer 'https://evil.com/' are blocked."}}
```

**Hvorfor API-restriksjoner er viktig selv med referrer-sjekk:** En angriper kan forfalske `Referer`-header fra serversiden. API-restriksjoner begrenser hvilke Google-tjenester nøkkelen gir tilgang til — en lekket nøkkel kan da ikke brukes mot andre Google APIs.

### Aktiverte API-er på prosjektet

API-restriksjoner på nøkkelen er noe annet enn hvilke API-er som er **aktivert på prosjektet**. En tjeneste kan stå aktivert selv om ingen nøkkel kan nå den — den teller likevel som aktiv bruk hos Google (vilkårsvarsler, fakturerbar tjeneste).

Aktivert i `tennerogtrivsel` per 2026-08-28:
```
apikeys.googleapis.com
drive.googleapis.com      # i bruk (CMS)
sheets.googleapis.com     # i bruk (CMS)
telemetry.googleapis.com
```

**Maps deaktivert 2026-08-28:** `maps-backend.googleapis.com` (Maps JavaScript API) og
`maps-embed-backend.googleapis.com` (Maps Embed API) sto fortsatt aktivert på prosjektet etter at
Google Maps-iframen ble erstattet med Leaflet + CartoDB i mars 2026. Ryddejobben 2026-05-31 fjernet
`maps-embed-backend` fra *nøkkelens* API-restriksjoner, ikke fra prosjektets aktiverte tjenester —
derfor fortsatte Google å sende varsler om Maps Platform-vilkår. Begge er nå deaktivert:

```bash
gcloud services disable maps-backend.googleapis.com maps-embed-backend.googleapis.com \
  --project=tennerogtrivsel
```

Kartet på kontaktsiden bruker Leaflet med CartoDB-tiles via CloudFront-proxyen og berøres ikke.
De to gjenværende `google.com/maps/search/`-lenkene (`Kontakt.astro`, `buildSchema.ts`) er vanlige
nettlenker til forbrukertjenesten Maps — ingen API-bruk, ingen nøkkel.

Sjekk aktiverte tjenester:
```bash
gcloud services list --enabled --project=tennerogtrivsel
```

## Akseptert risiko

| Funn | Begrunnelse |
|------|-------------|
| `unsafe-inline` i CSP (M4) | Nødvendig for Google OAuth og Tailwind v4. Mitigert av script-src whitelist og DOMPurify. |
| Token i sessionStorage (M5) | Ingen HTTPOnly-alternativ for klient-side OAuth. Token er nå i sessionStorage (dør med fanen) — `localStorage` beholder kun et boolsk `admin_remember_me`-flagg som er verdiløst for angriper. Mitigert av token-expiry (5 min margin) og CSP. |
| Ingen audit-logging (M6) | Krever ekstra infrastruktur. Kan vurderes som egen oppgave. |
| `repository_dispatch` uten tester (L6) | Akseptert avveining — koden er allerede testet på main, risiko begrenset til kompromittert Drive-innhold. |
| Admin-side offentlig (L5) | Alle data/funksjonalitet krever gyldig OAuth-token. `noindex` + `robots.txt Disallow` hindrer indeksering. |
| API-feilmeldinger til bruker (L7) | Admin er OAuth-beskyttet — kun autoriserte brukere ser feilmeldinger. Google API-detaljer i feilmeldinger gir ikke angrepsoverflate. |
| Vite dev proxy uten path-validering (L8) | Kun aktiv i dev, hardkodet til `basemaps.cartocdn.com`. Ingen brukerdata interpoleres i URL. |
| CARTO-vilkår pkt. 9.c.iii (server-side proxy) | Vilkårene lister «proxying or caching the content on the server side» som uakseptabel bruk, i en generell liste over elleve urelaterte forbud — klausulen står på egne bein, ikke som presisering av videresalgsforbudet i 9.c.i. Vår `/tiles/*`-proxy med 180 dagers cache er dekket av ordlyden. **Beslutning 2026-09-08:** vi går videre, da intensjonen bak forbudet er å hindre videresalg og videredistribusjon; alle kall stammer fra vår egen side, og vi tilbyr ikke tiles til tredjeparter. Proxyen er dessuten selve GDPR-tiltaket. **Restrisiko:** CARTO kan suspendere «at any time, in its sole discretion ... without prior notice», og vi har ingen overvåking som ville fanget det opp. |
| Raster-tiles under avvikling | CARTOs FAQ sier raster-basemaps «are being retired», at de vurderer å stanse dataoppdateringer, og anbefaler vektor «regardless of the watermark». Nøkkelkravet kan bli utvidet til vektor. Fiksen er holdbar, men har begrenset levetid — kartdataene kan bli frosset uten varsel. Veivalget vektor vs. selvhost (Protomaps PMTiles) er egen backlog-oppgave. |
| COOP-advarsler fra GIS (L9) | `Cross-Origin-Opener-Policy: same-origin-allow-popups` genererer konsolladvarsler fra GIS sin `m_migration_mod` — "would block the window.opener call". OAuth-funksjonalitet er upåvirket. GIS har interne fallback-mekanismer som håndterer dette. Akseptert. |

## Web Storage og modul-tilstand i tester

- Når kode under test bruker Web Storage, SKAL **begge** `localStorage.clear()` og
  `sessionStorage.clear()` kalles i `beforeEach` – ikke bare én av dem.
- `admin-auth.js` har modul-nivå-variabelen `_rememberMe` som **ikke** nullstilles av `vi.clearAllMocks()`. Tester som er sensitive for denne tilstanden MÅ eksplisitt kalle `setRememberMe(false)` i `beforeEach`.
- Nøkkelnavnet for "husk meg"-flagget er `admin_remember_me` i `localStorage` (ikke `admin_google_token` som tidligere). Token lagres utelukkende i `sessionStorage`.
