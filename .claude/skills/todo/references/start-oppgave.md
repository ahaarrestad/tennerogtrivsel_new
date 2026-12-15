# Start oppgave fra Backlog / Flytt oppgave til Pågående

> Denne fila lastes av `todo`-skillen når brukeren vil **starte/flytte en oppgave fra
> Backlog**. Til slutt ligger «Marker oppgave som fullført», som Fase 5 bruker.

Gå aldri rett til implementasjon. Rekkefølgen er fast: godkjent spec + plan → worktree →
implementasjon → ren review → arkivering → `/commit`. Hvordan du løser hvert ledd, velger du selv.

## Fase 1: Spec + plan — stopp til brukeren godkjenner

Spec svarer på *hva/hvorfor*, plan på *hvordan*. Størrelsen skal stå i forhold til oppgaven:

- **Små og mellomstore oppgaver** (få filer, ingen reelle designvalg): én fil
  `docs/plans/YYYY-MM-DD-<topic>.md` med spec og plan samlet, gjerne bare noen avsnitt.
- **Oppgaver med reelle designvalg eller flere deler:** egen spec i
  `docs/designs/YYYY-MM-DD-<topic>.md` og plan i `docs/plans/YYYY-MM-DD-<topic>.md`.

Har oppgaven allerede spec/plan (lenke i TODO.md), les dem, sjekk dem mot punktene under, og
oppsummer. Er behov
eller krav uklare, avklar med brukeren før du skriver.

**Ferdig når** dokumentet/-ene dekker dette — sjekk punktene før du presenterer, og fyll hull nå:

- Problem/mål: hvilket behov, og hvorfor
- Akseptansekriterier som kan etterprøves
- Hva som eksplisitt *ikke* er med
- Designvalg med begrunnelse, der det finnes valg
- Steg med filene som berøres
- Testbehov og definition of done
- Kjente risikoer
- Ingen åpne spørsmål som blokkerer

Lenken til planen (og ev. spec) i TODO.md legges inn i worktreet (Fase 2), ikke i hovedtreet —
en skitten `TODO.md` stopper `git pull --rebase`. Presenter kort, og vent på eksplisitt
godkjenning («ok», «kjør», «ja» el.l.). Ikke anta stilltiende samtykke. Ved tilbakemelding:
juster og presenter på nytt.

## Fase 2: Worktree (etter godkjenning)

1. **Lokal main må være synket først.** `EnterWorktree` brancher fra `origin/main`, og
   `/commit` fast-forwarder lokal main senere:
   ```bash
   git checkout main && git pull --rebase origin main
   git log --oneline origin/main..main   # tom = i sync
   ```
   Har main upushede commits, rebase worktree-branchen på lokal main (`git rebase main`) rett
   etter opprettelse, så de blir med.
2. Opprett worktree med `EnterWorktree`, og gjør det klart til bruk:
   ```bash
   npm ci
   bash scripts/setup-worktree.sh
   ```
   Setup-skriptet kopierer gitignorerte filer (innhold, bilder, `.env`). Spec/plan skrevet i
   hovedtreet før dette er ucommittet og følger ikke med: flytt dem inn.
3. Flytt oppgaven fra **Backlog** til **Pågående** i TODO.md med lenke til plan/spec, og si hvilken branch/worktree som
   brukes.

## Fase 3: Implementasjon

Følg den godkjente planen. Avvik du oppdager underveis: diskuter med brukeren før du endrer
retning.

## Fase 4: Review

1. Commit i worktreet med `/commit` **uten push**. Review-loop reviewer commits, ikke
   uncommittede endringer.
2. Kjør `review-loop`. Den looper selv (maks 3 runder). Ender den ikke med `REVIEW_LOOP: CLEAN`,
   ta de gjenstående funnene med brukeren.

## Fase 5: Arkiver — før `/commit`

Når reviewen er ren: følg «Marker oppgave som fullført» nedenfor *før* den endelige `/commit`.
Ellers havner arkiveringen utenfor PR-en.

## Fase 6: Commit + «ship it»

Kjør `/commit` selv; ikke bare foreslå den. Den eier all git-mekanikk, og push-godkjenningen i
Step 5b er stoppunktet. Ship-rekkefølgen (merge til main før worktreet fjernes) står i
`/commit` Step 5c.

---

## Marker oppgave som fullført

1. **Sjekk konteksten:**
   - **Del av den løpende flyten (Fase 5):** arkiver nå. Endringene committes i den påfølgende
     `/commit`, så uncommittede endringer er forventet.
   - **Frittstående** (oppgaven ble ferdig i en tidligere økt): sjekk først at alt er committet
     og pushet (`git status`, `git log --oneline origin/main..HEAD`). Er det ikke det, minn
     brukeren på `/commit` før arkivering.
2. Sett `- [x]` på oppgaven, og legg til et kort sammendrag av hva som ble gjort (problem og
   tiltak som underpunkter).
3. Flytt oppgaven fra TODO.md til TODO-archive.md (øverst).
4. Flytt plan og spec til `archive/` under samme katalog: `docs/plans/archive/`,
   `docs/designs/archive/`. Eldre filer under `docs/superpowers/plans/` og
   `docs/superpowers/specs/` flyttes til `archive/` der.
5. Oppdater lenkene i TODO-archive.md til de nye plasseringene, og bekreft.
