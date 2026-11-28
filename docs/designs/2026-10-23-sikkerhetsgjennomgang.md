# Helhetlig sikkerhetsgjennomgang — spec

**Dato:** 2026-10-23 · **Plan:** [2026-10-23-sikkerhetsgjennomgang](../plans/2026-10-23-sikkerhetsgjennomgang.md)
· **Erstatter:** [2026-05-14-planen](../plans/2026-05-14-helhetlig-sikkerhetsgjennomgang.md) (utdatert:
SHA-pinning, Dependabot for Actions, CSP-hasher og innerHTML-auditen er gjort siden)

## Problem og mål

Siden har vokst i flere runder (CSP i CloudFront, tile-proxy, kontaktskjema-Lambda, Drive-trigget
bygg, selvhelende vakter), og hver runde er sikret for seg. Ingen har sett hele kjeden samlet.
Målet er å finne svakheter som **realistisk** kan føre til ett av disse utfallene, rangert etter
sannsynlighet × konsekvens for en liten klinikkside:

1. **Ondsinnet innhold eller JS servert til pasienter**: forvanskning, phishing, skimming
2. **Overtakelse av en konto**: AWS, GitHub, Google eller domenet
3. **Lekkasje av personopplysninger**: kontaktskjemaet (navn, e-post, melding), logger
4. **Kostnadsangrep** mot AWS-kontoen: Lambda, SES, CloudFront, eller en kapret konto som utvinner kryptovaluta
5. **Siden er borte og kan ikke gjenopprettes raskt**

Samtidig gjelder det stående målet: brukeren skal være minst mulig involvert. Et tiltak som gir
løpende manuelt arbeid, må veie tungt for å bli anbefalt.

## Hvordan siden er deployet (rammene for vurderingen)

- **Statisk side:** Astro bygges i GitHub Actions og legges i S3 bak CloudFront. Siden har
  ingen egen server og ingen database med pasientdata.
- **Én dynamisk komponent:** kontaktskjema-Lambdaen (Function URL bak CloudFront, DynamoDB for
  rate limit, SES ut).
- **CMS:** Google Sheets/Drive. Admin-panelet er ren klientside med Google OAuth. Tilgang
  styres av Drive-deling, og Google håndhever den.
- **Veier til prod:**
  - push til main (via PR og auto-merge)
  - Dependabot auto-merge
  - `repository_dispatch` fra en Apps Script med egen PAT
  - manuell `workflow_dispatch`
  - direkte AWS-tilgang (CI-nøkler, `cli-admin` lokalt, root)
- **Repoet er offentlig.** Det åpner for fork-PR-er, og alt som committes kan leses av alle.
- **Ingen IaC:** AWS er satt opp med scripts og CLI (se `sikkerhet.md` «Hvorfor ikke IaC?»).

**Pragmatiske konsekvenser:**
- Backup av S3 har lav verdi. Siden kan bygges på nytt fra git og Drive.
- Betalte tjenester (WAF, GuardDuty, Shield Advanced) anbefales bare når et konkret funn begrunner det.
- Skrivetilgang betyr mer enn lesetilgang. Innholdet i Drive er uansett publisert på siden.

## Trusselmodell

**Med:**
- Opportunistiske angripere og bots
- Kompromitterte npm-pakker eller Actions
- Tokens eller nøkler som lekker (laptop, logg, feilcommit)
- En phishet Google- eller GitHub-konto
- Ondsinnede fork-PR-er
- DNS- eller subdomene-kapring
- Kostnadsmisbruk

**Ikke med:** statlige aktører, målrettede innsideangrep, fysisk tilgang, og kompromittering hos
selve AWS, GitHub eller Google.

## Krav og akseptansekriterier

1. **Hvert sjekkpunkt i planen er besvart med bevis:** kommando og relevant utdrag, eller en
   eksplisitt kodehenvisning. Kan Claude ikke verifisere punktet, står det «bruker må sjekke X»
   med nøyaktig hvor. «Antatt OK» er ikke et gyldig svar.
2. **Hvert funn har alvorlighetsgrad etter skalaen under,** angrepsvei i én setning og anbefalt
   tiltak. Tiltaket har kostnad i tid, penger og løpende involvering.
3. **Kritiske funn meldes straks** når de oppdages, og venter ikke på samlet presentasjon.
4. **Ingen endringer i AWS, GitHub, Google, DNS eller kode** før brukeren har godkjent tiltaket.
   Selve gjennomgangen bruker kun lesende kall.
5. **Hvert funn får én beslutning fra brukeren:**
   - **fiks nå:** i denne oppgaven
   - **egen oppgave:** ny backlog-oppgave med beskrivelse
   - **akseptert risiko:** ny rad i «Akseptert risiko» i `sikkerhet.md`, med begrunnelse
   - **avvist:** feil eller irrelevant, med begrunnelse i rapporten
6. **Sluttprodukter:**
   - Rapporten `docs/audits/2026-10-23-sikkerhetsgjennomgang.md`, med regler for offentliggjøring under
   - Oppdatert `docs/architecture/sikkerhet.md` med nye fakta, aksepterte risikoer og eventuelle
     nye rutiner
   - Nye backlog-oppgaver i `TODO.md`
   - «Fiks nå»-tiltakene gjennomført og verifisert
7. **Den pågående oppgaven «Sikkerhetshardening» (Task 3, PAT) vurderes i domene A.**
   Konklusjonen der, enten fiks eller akseptert risiko, lukker den oppgaven.

## Alvorlighetsskala

| Grad | Kriterium |
|------|-----------|
| **Kritisk** | Kan utnyttes nå uten forutsetninger, og gir kontroll over prod, en konto eller persondata |
| **Høy** | Krever én realistisk forutsetning (ett lekket token, én phishet konto) og gir kontroll over prod, en konto eller persondata. Gjelder også manglende grunnkontroll som MFA på root/registrar, og statiske nøkler med bred tilgang som ligger utenfor brukerens kontroll (graderes etter rekkevidde og eksponering, ikke alder alene; sletting eller OIDC foretrekkes framfor periodisk rotasjon) |
| **Middels** | Krever flere forutsetninger, eller har begrenset konsekvens: kostnad, spam, eller forvanskning som oppdages raskt og lar seg rulle tilbake |
| **Lav** | Forsvar i dybden eller hygiene, uten kjent angrepsvei |
| **Info** | Observasjon uten anbefalt tiltak |

## Avgrensninger (non-goals)

- **Ingen aktiv testing mot prod:** ingen fuzzing, lasttest, brute force eller utnyttelsesforsøk.
  Unntaket er passive kall som besøkende også gjør (curl av sider og headere, `dig`).
- **Ingen migrering til IaC.** Ingen nye miljøer (dev-test-prod er forkastet).
- **Juridisk GDPR er utenfor.** Det har egne backlog-oppgaver. Teknisk PII-flyt (hvor
  kontaktskjemadata havner, logger, oppbevaringstid) er derimot med.
- **Ingen generell kodekvalitet,** bare sikkerhetsrelevant kode.
- **Større tiltak gjennomføres ikke i denne oppgaven.** Eksempler er OIDC-migrering og
  PAT-bytte til GitHub App. De blir egne oppgaver med egen spec og plan, med mindre de er små
  nok for «fiks nå» (se planen).

## Designvalg

**Claude kjører sjekkene selv.**
- Verktøyene er `aws`, `gh`, `gcloud`, `dig`, RDAP via `curl`, zizmor og gitleaks via `docker`,
  og kodelesing.
- Kun lesende kall: `get`, `list` og `describe`. Brukeren velger ved godkjenning av planen om
  dette også skal håndheves teknisk, for eksempel med en egen lese-rolle i AWS (planens Task 0.1).
- Begrunnelse: brukeren vil ikke klikke i konsoller (minnet `feedback-aws-via-cli`).
- Bare det som krever brukerens innlogging og ikke har API, samles i én liste som brukeren
  sjekker på én gang:
  - registrarkontoen
  - GitHubs PAT-oversikt
  - Apps Script-eierskap
  - Google OAuth-klientens origins

**Én samlet presentasjon i stedet for stopp etter hvert domene.**
- Den gamle planen stoppet etter hvert domene. For å holde brukerens involvering lav kjøres alle
  domener først. Funnene presenteres så samlet, gruppert per domene, med anbefaling per funn.
  Brukeren tar beslutningene i én runde.
- Kritiske funn er unntaket og meldes straks (krav 3). Høy-funn listes kort ved slutten av hver
  økt, slik at brukeren kan velge å ta dem med en gang.

**Offentlig repo, så ingen detaljerte åpne funn i git.**
- Funn som er åpne og Middels eller høyere, skrives i en arbeidsfil **utenfor repoet**:
  `/home/asbjorn/IdeaProjects/sikkerhetsgjennomgang-2026-10-funn.md`. Den er persistent mellom
  økter og publiseres aldri.
- Rapporten i `docs/audits/` committes først når hvert funn er fikset, akseptert, avvist eller
  flyttet til egen oppgave. **Alle funn som fortsatt kan utnyttes** (egne oppgaver og aksepterte
  risikoer) beskrives der, i `sikkerhet.md` og i `TODO.md` generisk («stram inn rettighetene til
  CI-nøkkelen»), uten konkret angrepsoppskrift. En kald reviewer kontrollerer dette før commit.
- Arbeidsfilen slettes når PR-en er merget. Sporet trengs ikke: rapporten har beslutningene og
  begrunnelsene, og detaljene kan finnes igjen ved å kjøre sjekkene på nytt.

**«Fiks nå» betyr små tiltak.**
- Et tiltak kvalifiserer når det:
  - tar under omtrent 1 time
  - kan reverseres
  - ikke gir løpende arbeid
  - ikke krever ny arkitektur

  Eksempler: fjerne unødvendige workflow-rettigheter, CAA-post i DNS, budsjettvarsel i AWS,
  logg-retensjon på Lambda, slette ubrukte nøkler eller secrets.
- AWS-endringer gjøres med CLI: først test, så verifisering, så prod.
- Kodeendringer går via worktree, kvalitetsport og PR som vanlig.

## Åpne spørsmål

Ingen som blokkerer planleggingen. Punktene som krever brukerens innlogging, er listet i planens
Task 8 og samles i én forespørsel.
