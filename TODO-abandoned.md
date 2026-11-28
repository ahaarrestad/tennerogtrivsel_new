# Forkastede oppgaver – Tenner og Trivsel

> Oppgaver vi bevisst har valgt å ikke gjøre. Bevart for kontekst — så de ikke dukker opp igjen som «ny idé». Merket `[~]`.
>
> Aktive oppgaver finnes i [TODO.md](TODO.md), fullførte i [TODO-archive.md](TODO-archive.md).

- [~] **«Bygg nå»-knapp i admin** — *forkastet 2026-07-08* ([plan](docs/superpowers/plans/2026-03-21-bygg-na-knapp.md)) ([spec](docs/superpowers/specs/2026-03-21-bygg-na-knapp-design.md))
  - Lambda Function URL-proxy som verifiserer Google OAuth-token og kaller GitHub `repository_dispatch`; knapp i admin-dashboard med spinner/status
  - **Begrunnelse:** Bruker ønsker ikke å gjennomføre denne.

- [~] **Audit trail for admin-panelet** — *forkastet 2026-07-08* ([plan](docs/superpowers/plans/2026-05-14-endringslogg-admin.md)) ([spec](docs/superpowers/specs/2026-05-14-endringslogg-admin-design.md))
  - Logg hvem som gjør hvilke endringer når, i eget Google Sheets-ark synlig som fane i admin-UI
  - **Begrunnelse:** Bruker ønsker ikke å gjennomføre denne.

- [~] **Dev-Test-Prod miljø oppsett** — *forkastet 2026-10-23* ([plan](docs/plans/2026-02-27-dev-test-prod.md))
  - Push til main → test, manuell dispatch → prod, Drive-oppdatering → prod; `workflow_dispatch`-input for miljøvalg og GitHub Environment med protection rules for deploy-jobben
  - **Begrunnelse:** Bruker ønsker ikke å gjennomføre denne.
