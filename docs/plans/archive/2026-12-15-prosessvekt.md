# Plan: Lettere prosess — superpowers av, mål framfor oppskrift

Spec: [docs/designs/archive/2026-12-15-prosessvekt.md](../../designs/archive/2026-12-15-prosessvekt.md)

## Mål og avgrensninger

Superpowers slås av i dette prosjektet og evalueres etter fire uker. Tre generiske skills skrives om til mål
og kriterier, og avhengigheten til superpowers fjernes fra `todo`. Utfallskontrollene (commit,
quality-gate, review-loop, helsesjekk) beholdes.

*Ikke med:* global avinstallasjon, endringer i brukerens globale CLAUDE.md, omskriving av
commit/quality-gate/review-loop/helsesjekk, kode, CI.

## Steg

### 1. Superpowers av (lokalt, utenfor PR-en)

1. Kjør `claude plugin disable superpowers@claude-plugins-official --scope local`. Kommandoen skriver
   til den gitignorerte `.claude/settings.local.json`, så endringen går ikke via PR. Fjern de sju
   `Skill(superpowers:*)`-tillatelsene i samme fil.
2. Verifiser: kjør `claude -p "svar kun: ok"` i prosjektroten. Det nyeste transkriptet under
   `~/.claude/projects/-home-asbjorn-IdeaProjects-tennerogtrivsel2/` skal ikke inneholde «You have
   superpowers», og skill-listen skal ikke ha `superpowers:`-skills. Alle 42 eksisterende transkripter
   inneholder teksten, så sjekken skiller. Sjekk også at `~/.claude/settings.json` er uendret.
3. Notér for evalueringen: injeksjonen er ~3,6 kB per økt. Effekten som skal vurderes, er atferd i
   interaktive økter, ikke tokens (se spec, designvalg).

### 2. Fjern superpowers-avhengigheten i `todo`

- `.claude/skills/todo/SKILL.md`: fjern `Skill(superpowers:brainstorming)` og
  `Skill(superpowers:using-git-worktrees)` fra `allowed-tools`. Legg til `Bash(npm ci)` og
  `Bash(bash scripts/setup-worktree.sh)`.
- `.claude/skills/todo/references/start-oppgave.md`:
  - Steg 2: erstatt «Bruk `superpowers:brainstorming`» med en kort instruks: avklar behov og krav
    med brukeren ved uklarhet, og skriv spec etter kriteriene som allerede står der.
  - Steg 7: erstatt «Invoke `superpowers:using-git-worktrees`» med «Opprett worktree med
    `EnterWorktree`, kjør deretter `npm ci` og `bash scripts/setup-worktree.sh`». Superpowers-skillen
    sørget for `npm install`, og ingen prosjekt-skill gjør det i dag.
  - Gjør §0 proporsjonal: små og mellomstore oppgaver får én fil (spec og plan samlet), og egne
    dokumenter brukes bare når designet har reelle valg. Behold godkjenningsgaten, worktree-gaten og
    arkiver-før-commit.
  - Stramme inn ordlyden der den gjentar seg. Ingen gate fjernes.
- `.claude/skills/todo/references/gjenoppta.md`: erstatt `superpowers:using-git-worktrees` med
  `EnterWorktree` + `npm ci` + `setup-worktree.sh`, som i steg 7.
- `docs/superpowers/`-stiene i arkiveringsreglene beholdes, fordi eldre planer ligger der.

### 3. Skriv om tre skills til mål + kontekst + rapport

Felles mal for hver: **Formål** (1–2 setninger) → **Det du ikke kan vite selv** (prosjektfakta,
gotchas, hvor ting ligger) → **En god rapport** (kriterier) → **Format**. Generiske sjekklister
fjernes. Frontmatter (`name`, `description`, `allowed-tools`) beholdes, med mindre et verktøy åpenbart
mangler eller ikke trengs.

- `.claude/skills/deps/SKILL.md` (128 linjer):
  - Fjern utdatert kontekst: `googleapis` og `dotenv` er borte, og `sharp` er deklarert.
  - Ta med `lambda/kontakt-form-handler/package.json`, som har egen Dependabot-gruppe.
  - Behold skillet mellom build-tid og klient-runtime for deps/devDeps.
  - Pek på overrides og vaktjobber (`blocked-upgrades-watch.yml`) og på
    `project_dependabot_npm_ci_optional_deps`-mønsteret.
  - Behold rapportformatet.
- `.claude/skills/security-audit/SKILL.md` (155 linjer):
  - Behold arkitekturkonteksten (headers i CloudFront i prod, middleware bare i dev, DOMPurify-regel,
    OAuth-klient-ID er forventet).
  - Pek på `docs/architecture/sikkerhet.md` og `docs/guides/security-guide.md` i stedet for å
    gjenta dem.
  - Rett CSP-kommandoen til å bruke `.claude/skills/_shared/run-e2e.sh`, fordi `astro dev`
    backgrounder seg selv.
  - Fjern de generiske OWASP-punktlistene.
  - Disse reglene må overleve: DOMPurify fjerner inline-handlere, så event listeners må festes
    programmatisk. CSP i prod ligger i CloudFront og må samsvare med `security-headers.ts`.
  - `allowed-tools`: legg til `Bash(bash .claude/skills/_shared/run-e2e.sh*)`. Skriptet sender
    argumentene videre til `playwright test`, f.eks. `… run-e2e.sh csp-check --project=chromium`.
- `.claude/skills/ux-review/SKILL.md` (106 linjer):
  - Behold målgruppe, variant-mønsteret og design-guide-regelen (bare semantiske tokens).
  - Behold at `tests/accessibility.spec.ts` finnes, og kjør den via `run-e2e.sh accessibility
    --project=chromium`. Legg til samme `allowed-tools`-tillatelse som i security-audit.
  - Fjern generiske WCAG- og typografi-lister som modellen kan selv.
  - Behold rapportformatet.

### 4. Lås beslutningen om utfallskontrollene

- Ny memory `feedback_prosessvekt.md`: superpowers er av i prosjektet (forsøk fra 2026-12-15,
  evalueres 2027-01-12). Skills skal si hva og ikke hvordan. Commit, quality-gate, review-loop,
  reviewer-prompt og helsesjekk er utfallskontroller og sikkerhetsgjerder, og de skal ikke forenkles
  bort. Pekeren legges i `MEMORY.md`.
- Oppdater `project_opus55_arbeidsflyt.md` hvis den nevner superpowers-skills som om de var i bruk.

### 5. Evaluering som oppfølging

- Ny, egen backlog-oppgave i `TODO.md`: «Evaluer superpowers-forsøket (fra 2027-01-12)». Den ser på
  de interaktive øktene siden 2026-12-16: om noe manglet (debugging-disiplin, verifisering, TDD),
  om review-funn og omarbeid endret seg, og hvordan brukeren opplevde øktene. Deretter beslutter
  den: beholde av, slå på igjen, eller løfte enkelte skills inn som prosjekt-skills. Selve
  oppgaven her («Vurder superpowers-pluginen …») arkiveres som vanlig.

## Test og definition of done

- Det finnes ingen kjørende kode. `/quality-gate` hoppes over fordi alle endrede stier er `*.md`
  under `.claude/` eller `docs/`, eller `TODO*.md`. Review gjøres likevel av en fersk agent, fordi
  `.claude/**` regnes som kjørbare agent-instruksjoner (`/commit` 4.5).
- `grep -rn "superpowers:" .claude/skills` gir ingen treff. Arkivstiene `docs/superpowers/` har
  ikke kolon og blir stående.
- `wc -l` før → etter for deps (128), security-audit (155), ux-review (106) og start-oppgave (149)
  viser tydelig nedgang.
- Hver omskrevne skill er røyktestet én gang:
  - `/deps` gir en rapport uten å nevne `googleapis` eller `dotenv` som funn.
  - `/security-audit` (avgrenset scope, f.eks. `src/scripts/admin-*`) og `/ux-review` (én side)
    gir rapport i riktig format.
  - Røyktestene kjøres i en ny økt der superpowers er av.
- Steg 1-verifiseringen er bestått, og spec-kriteriene er oppfylt.

## Risiko og usikkerhet

- **`enabledPlugins: false` på lokalt nivå overstyrer kanskje ikke `true` globalt.** Steg 1.2 fanger
  dette. Faller den gjennom, er alternativet å slå pluginen av globalt med `/plugin`. Det rammer
  xDrip og krever brukerens ja.
- **Evalueringen er skjønn, ikke måling.** Fire uker interaktivt arbeid er et lite og ujevnt
  utvalg. Det er godt nok for å bestemme om pluginen skal være av i ett prosjekt, og beslutningen
  kan reverseres med én kommando.
- **Omskrevne skills kan miste en prosjektregel.** Reviewen får eksplisitt beskjed om å
  sammenligne gammel og ny versjon og liste opp hver regel som har forsvunnet.
- **Uten superpowers forsvinner `systematic-debugging`, `verification-before-completion` og
  `test-driven-development` i dette prosjektet.** Prosjektets test-guide og quality-gate dekker det
  vesentlige. Evalueringen ser etter om noe av dette savnes.
