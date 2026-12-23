# css-select-override (#578)

*Liten oppgave — spec og plan er slått sammen (TODO-arbeidsflyten, §0).*

## Problem
Scheduled Security Audit ble rød 2026-12-23 og åpnet #578. Seks funn i `domutils@3.2.2` (to høye,
fire middels) er rettet i 4.1.0. Kjeden er `astro` → `svgo@4.1.0` → `css-select@6` → `domutils@3`.
Nyeste svgo krever fortsatt `css-select ^6.0.0`, så selvhelingen kommer ikke til.

Praktisk risiko er lav: svgo er ikke slått på i Astro-konfigurasjonen vår, og svgo bruker sin egen
adapter i stedet for funksjonene i `domutils`.

## Designvalg
Override av `css-select` til `^7.0.0`, ikke av `domutils` direkte. `css-select@6` krasjer mot
`domutils@4` når standardadapteren brukes (`adapter.isTag is not a function`). Svgo treffer ikke
feilen, men kombinasjonen ville vært en skjult felle. `css-select@7` er laget for `domutils ^4.0.2`.

## Tiltak
- `package.json`: override `"css-select": "^7.0.0"`, og oppdatert lockfil (`domutils` 4.1.2).
- `blocked-upgrades-watch.yml`: ny jobb `css-select-override` som åpner en `override-watch`-issue
  når `svgo@latest` endrer kravet fra `^6.0.0`.

## Akseptansekriterier
- `npm ls domutils --all` viser bare 4.1.0 eller nyere, og `npm audit` har ingen funn.
- svgo gir samme resultat som før på en SVG med selektorer i `<style>`, og `require('svgo')` virker.
- Kvalitetsporten er grønn, inkludert build.
- Etter merge blir Security Audit grønn ved en ny kjøring, og #578 lukkes automatisk.

## Ikke med
Ingen endring i svgo- eller astro-versjon. `css-what`-overriden beholdes, siden svgo også krever
`css-what ^7.0.0` direkte.

## Risiko
css-select 7 er en ny hovedversjon. Svgos bruk (`is`, `selectAll`, `selectOne` med egen adapter) er
testet mot den.
