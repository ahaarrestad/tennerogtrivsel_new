---
name: deps
description: "Use when the user says 'deps', 'dependencies', 'avhengigheter', 'dependency check', 'sjekk avhengigheter', 'npm audit', 'package size', 'bundle size', or asks about reducing node_modules size or cleaning up packages."
disable-model-invocation: false
allowed-tools: ["Read", "Glob", "Grep", "Bash(npm *)", "Bash(du *)", "Bash(node *)"]
---

# Dependency Audit

**Formål:** gi brukeren et ærlig bilde av avhengighetene: hva som er unødvendig, feilplassert,
sårbart eller utdatert, og hva det lønner seg å gjøre med det. Les bare. Endringer gjøres som
egen oppgave.

## Det du ikke kan vite selv

- **To pakketrær:** rot (`package.json`, Astro-siden) og `lambda/kontakt-form-handler/`
  (AWS SDK, egen Dependabot-gruppe, kjøres i Lambda). Vurder dem hver for seg.
- **Build-tid vs. klient:** `sync-data.js`, `scripts/` og `astro.config.mjs` kjører bare ved build.
  Pakker som bare brukes der, hører hjemme i `devDependencies`. Det som importeres fra
  `src/scripts/` og havner i nettleserbunten, skal i `dependencies`. `@types/*` hører alltid til
  `devDependencies`.
- **Overrides er bevisste.** Hver override i `package.json` finnes av en grunn, ofte en
  sikkerhetsfiks som oppstrøms ikke har tatt inn ennå. Noen har en vaktjobb i
  `.github/workflows/blocked-upgrades-watch.yml` som varsler når de kan fjernes. Se
  `docs/plans/archive/` for begrunnelsen før du foreslår å fjerne en.
- **Dependabot har cooldown** (7 dager, 30 for major) i `.github/dependabot.yml`. En utdatert pakke
  kan bare være innenfor cooldown, og er da ikke et funn.
- **`npm ci` som feiler med «Missing from lock file»** på optional plattformpakker skyldes
  upubliserte pakker oppstrøms, ikke vår lockfil. Fiksen er en målrettet `npm update <pakke>`.
- **Google-pakker og `sharp`:** oppgraderinger må verifiseres med ekte `npm run sync` + build, ikke
  bare tester. Ta det med i anbefalingen.
- **Engines:** `engines.node` og `.nvmrc` styrer Node-versjonen. CI leser `.nvmrc`.

## En god rapport

- bygger på målinger (`du`, `npm ls`, `npm audit`, `npm outdated`, grep etter imports), ikke
  antakelser
- skiller funn som påvirker produksjon (klientbunt, Lambda) fra de som bare gjelder build og dev
- foreslår bare tiltak som har en reell gevinst, med anslått gevinst, innsats og risiko
- sier tydelig når noe er i orden

## Format

```
## Dependency Audit Report
### Sikkerhet        — audit-funn per alvorlighet, prod vs. dev/build
### Feilplasserte    — deps ↔ devDeps
### Ubrukte / manglende
### Utdaterte        — major-hopp av betydning (husk cooldown)
### Størrelse        — de største pakkene og om de trengs
### Anbefalte steg   — prioritert etter gevinst/innsats
| Handling | Gevinst | Innsats | Risiko |
```
