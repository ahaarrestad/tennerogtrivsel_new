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
- **Build-tid vs. klient:** `src/scripts/sync-data.js` (og andre Node-skript i `src/scripts/` som
  ikke havner i klientbunten), `scripts/` og `astro.config.mjs` kjører bare ved build. Pakker som
  bare brukes der, *kan* ligge i `devDependencies`, men på en statisk side gir flytting liten
  gevinst. Rapporter det bare der det har praktisk betydning (f.eks. i Lambdaen). `@types/*` hører
  alltid til `devDependencies`.
- **Overrides er bevisste.** Hver override i `package.json` finnes av en grunn, ofte en
  sikkerhetsfiks som oppstrøms ikke har tatt inn ennå. Noen har en vaktjobb i
  `.github/workflows/blocked-upgrades-watch.yml` som varsler når de kan fjernes. Se
  `docs/plans/archive/` for begrunnelsen før du foreslår å fjerne en.
- **Dependabot har cooldown** (3 dager patch, 7 minor, 30 major) i `.github/dependabot.yml`. En
  utdatert pakke kan bare være innenfor cooldown, og er da ikke et funn.
- **`typescript@7` er bevisst blokkert** (`ignore` i `dependabot.yml`, vaktjobb i
  `blocked-upgrades-watch.yml`). Ikke anbefal oppgraderingen før vaktjobben melder klar.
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
