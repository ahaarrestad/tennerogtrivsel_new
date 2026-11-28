# Fjern minimatch-overriden (#551)

Spec og plan i én fil (§0, liten mekanisk oppgave).

## Spec

**Problem:** `package.json` har `overrides.minimatch: "^11.0.1"`. Den ble lagt inn fordi eslint-pakkene
krevde sårbar `minimatch ^10` (GHSA-g3hv-75wg-m249, fikset først i 11.0.1). Etter Dependabot-bumpen
2026-11-28 (`typescript-eslint` 8.73.0) krever ingen pakke på main lenger `^10`:

| Pakke | Krav |
|---|---|
| `eslint` | `^11.0.5` |
| `@eslint/config-array` | `^11.0.5` |
| `@typescript-eslint/typescript-estree` | `^11.0.1` |

Overriden er nå overflødig og i tillegg skadelig. Den låser minimatch på 11.0.2, under det eslint
krever (`^11.0.5`). Ved en framtidig `^12` ville den holdt pakkene stille tilbake.

**Akseptansekriterier:**
- `overrides.minimatch` er fjernet fra `package.json`.
- `npm ls minimatch` viser én versjon ≥ 11.0.5, uten «invalid» eller «overridden».
- Ingen minimatch 10.x i `package-lock.json`.
- Jobben `minimatch-override` er slettet fra `.github/workflows/blocked-upgrades-watch.yml`.
- `npm audit` har ingen nye funn.
- Kvalitetsporten er grønn.
- PR-en lukker #551.

**Non-goals:** andre overrides (`rimraf`, `vite`, `esbuild`, `postcss-selector-parser`) og andre
jobber i `blocked-upgrades-watch.yml` røres ikke.

## Plan

1. Lag en worktree fra fersk main og kjør `scripts/setup-worktree.sh`.
2. `package.json`: fjern linja `"minimatch": "^11.0.1"` under `overrides`, og rett kommaet på linja før.
3. `npm install`, og kontroller `npm ls minimatch` og lockfila mot akseptansekriteriene.
4. `.github/workflows/blocked-upgrades-watch.yml`: slett hele jobben `minimatch-override`.
   Sjekk at ingen annen jobb har `needs: minimatch-override`. Valider YAML-en
   (`python3 -c 'import yaml…'`).
5. Fjern oppgaven fra Backlog i `TODO.md` og arkiver den i `TODO-archive.md`. Flytt denne planen
   til `docs/plans/archive/`.
6. `/commit`: kvalitetsport, review og push-godkjenning, deretter PR med `Closes #551`.

**Tester:** Ingen nye tester trengs, fordi oppgaven ikke endrer kode. Lint, unit, E2E og build i
kvalitetsporten dekker at eslint og minimatch fortsatt virker.

**Risiko:**
- En pakke som trenger minimatch 3 eller 9 kan ha fått 11 via den globale overriden. Når overriden
  fjernes, får den sin egen versjon. Det er bare tryggere. `npm ls` viser om det skjer.
- Om `npm install` drar inn andre oppdateringer i lockfila: hold diffen til minimatch, og se over
  resten før commit.
