---
name: security-audit
description: "Use when the user says 'security audit', 'sikkerhetssjekk', 'security check', 'sjekk sikkerhet', 'scan for vulnerabilities', 'XSS check', or asks about the security posture of the project. Also trigger when reviewing admin panel code or authentication flows."
disable-model-invocation: false
allowed-tools: ["Read", "Glob", "Grep", "Bash(npm audit*)", "Bash(git log*)", "Bash(git diff*)", "Bash(bash .claude/skills/_shared/run-e2e.sh*)"]
---

# Security Audit

**Formål:** finne reelle, utnyttbare svakheter i det som er bedt om, og si tydelig hva som er i
orden. Les bare. Fikser blir egne oppgaver.

**Scope:** bruk scopet fra forespørselen eller oppgaven (f.eks. filene i branch-diffen). Hvis det
er uklart, spør: hele prosjektet, adminpanelet, den offentlige siden, build-pipelinen, eller en
bestemt fil.

## Det du ikke kan vite selv

Les `docs/architecture/sikkerhet.md` og `docs/guides/security-guide.md` før du vurderer funn.
Det viktigste:

- **Ingen server i prod.** Statisk Astro på S3 + CloudFront. Adminpanelet (`/admin/`) er en
  klient-SPA med Google OAuth (GIS + gapi). Tilgangen styres av Google-kontoens rettigheter til
  Sheets/Drive, ikke av vår kode. Token ligger i `sessionStorage` (`src/scripts/admin-auth.js`).
- **Forventet og OK:** OAuth-klient-ID-en i klientkoden.
- **Headere:** sannhetskilden er `src/utils/security-headers.ts`. Middleware (`src/middleware.ts`)
  setter dem bare i lokal dev. I test og prod kommer de fra en CloudFront Response Headers Policy.
  Bare CSP-strengen i prod oppdateres av CI ved deploy (`scripts/update-cloudfront-csp.mjs`). Øvrige
  headere, og alt i test, oppdateres manuelt med `scripts/setup-response-headers-policy.mjs`. Du kan
  ikke lese CloudFront selv: sammenlign `security-headers.ts` med setup-skriptet, og rapporter avvik
  der som et funn.
- **CSP-unntakene er begrunnet** i kommentarene i `security-headers.ts` (f.eks. `blob:` i
  `connect-src`, Drive-domener i `img-src`). Ikke foreslå å fjerne dem uten å ha lest begrunnelsen.
- **CSP bruker hasher uten `'unsafe-hashes'`,** så inline event-handlere blokkeres stille i prod.
  DOMPurify fjerner dem også. Event-lyttere må derfor festes programmatisk etter `innerHTML`.
- **innerHTML-regelen:** interpolert `innerHTML`/`outerHTML` krever `DOMPurify.sanitize()`,
  `escapeHtml()` eller en `// safe: <begrunnelse>`-kommentar. ESLint-regelen
  `local/no-unsafe-inner-html` håndhever dette bare i `src/scripts/`. Kjente begrensninger står i
  security-guide.
- **Build-pipelinen** (`src/scripts/sync-data.js`) henter CMS-innhold fra Sheets/Drive ved build. Det innholdet
  er ikke tillitsverdig: det kan nå `set:html`, markdown-rendering og URL-er (`javascript:`).
- **Hemmeligheter** ligger i `.env` (gitignorert) og i GitHub Secrets. `MY_GITHUB_PAT` har kjent
  stor blast-radius (utsatt oppgave i TODO.md).
- **Ingen IP-logging** av besøkende. Logging som tar med `c-ip` eller lignende, er et funn. Lambdaens
  rate limit nøkler på IP i DynamoDB med vilje (se `docs/architecture/aws-infrastruktur.md`); det er
  ikke logging.
- **Kontaktskjemaet** er en Lambda (`lambda/kontakt-form-handler/`) med egne avhengigheter.

**Verktøy:**
- `npm audit` (rot og Lambda)
- E2E under `dev:secure` (CSP aktiv):
  `bash .claude/skills/_shared/run-e2e.sh --project=chromium`. `astro dev` backgrounder seg selv
  under en agent, og skriptet håndterer det.
- `tests/csp-check.spec.ts` er ekskludert med `testIgnore` i `playwright.config.ts` og finner
  ingen tester via CLI. Ikke rapporter det som et CSP-brudd; nevn at den manuelle sjekken ikke er
  kjørt.

## Et godt funn

- er konkret: fil og linje, og hvordan det kan utnyttes i *denne* arkitekturen (ikke generisk OWASP)
- har realistisk alvorlighet: en angrepsvei som krever Google-tilgang til arket, er noe annet enn
  anonym XSS
- har en konkret fiks, gjerne med kode

## Format

```
## Security Audit Report — <scope>
### Kritisk   — databrudd, uautorisert tilgang, kodekjøring
### Høy       — betydelig, men krever spesielle forutsetninger
### Medium    — mangler i forsvar i dybden
### Lav       — beste praksis, informasjon
### Bestått   — hva som ble sjekket og er i orden
```

Hvert funn: **Hva** · **Hvor** · **Risiko** · **Fiks** · **Prioritet**.
