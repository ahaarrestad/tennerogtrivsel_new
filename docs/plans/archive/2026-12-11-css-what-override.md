# css-what-override (#565)

*Liten oppgave — spec og plan er slått sammen (TODO-arbeidsflyten, §0).*

## Problem
Scheduled Security Audit ble rød 2026-12-10 og åpnet #565. Tre middels funn i `css-what@7.0.0`
(GHSA-2xp8-p559-r942, GHSA-4x64-245j-54h4, GHSA-9j36-46c5-8qff) er rettet i 8.1.0. Kjeden er
`astro` → `svgo@4.1.0` → `css-what` (direkte og via `css-select@6`). Nyeste svgo krever fortsatt
`^7.0.0`, så selvhelingen kommer ikke til.

## Tiltak
- `package.json`: override `"css-what": "^8.1.0"`, og oppdatert lockfil.
- `blocked-upgrades-watch.yml`: ny jobb `css-what-override` som åpner en `override-watch`-issue
  når `svgo@latest` endrer kravet fra `^7.0.0`, slik at overriden ikke blir glemt.

## Akseptansekriterier
- `npm ls css-what` viser bare 8.1.0, og `npm audit` og OSV har ingen css-what-funn.
- svgo fungerer med 8.1.0: selektorer i `<style>` blir tolket og stilene lagt inn (verifisert lokalt).
- Kvalitetsporten er grønn, inkludert build.
- Etter merge blir Security Audit grønn ved en ny kjøring, og #565 lukkes automatisk.

## Ikke med
Ingen endring i svgo- eller astro-versjon.

## Risiko
css-what 8 er bare ESM. Node 26 klarer `require()` av ESM, og det er verifisert med `require('svgo')`.
