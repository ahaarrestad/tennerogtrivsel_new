# Spec: Lettere prosess — superpowers av, mål framfor oppskrift

*2026-12-15 · utløst av Randal Olson, «The Superpowers plugin is probably making your AI coding agent worse» (randalolson.com, 2026-12-12)*

## Problem / mål

Artikkelen målte 42 SWE-oppgaver med og uten superpowers-pluginen. De sterkeste modellene løste
*færre* oppgaver med pluginen, og alle brukte mer tid og penger. Forfatterens råd er å skrive
instruksjoner som sier **hva** som skal oppnås og hva «godt» er, ikke **hvordan**, og å teste
instruksjonene på nytt ved modellbytte. Utvalget er lite, og det gjelder Codex-modeller — ikke Claude.

Hos oss er det meste av prosessen prosjektets egne skills, ikke superpowers. To ting kan likevel
gjøres lettere:

1. Superpowers' SessionStart-hook injiserer `using-superpowers` i hver økt («1 % sjanse → MÅ
   invokere skill»). Det er ren «hvordan»-styring, og den kommer i konflikt med brukerens globale
   CLAUDE.md, som allerede opphever regelen.
2. Noen av våre egne skills er generiske stegoppskrifter for ting modellen kan selv (deps,
   security-audit, ux-review). Andre peker på superpowers-skills som ikke trengs.

Målet er mindre styring og færre tokens per oppgave, **uten** å svekke de kontrollene som sjekker
resultatet.

## Krav og akseptansekriterier

**1. Superpowers av i dette prosjektet**
- Pluginen er slått av med lokalt scope (`claude plugin disable superpowers@claude-plugins-official --scope local`,
  som skriver til den gitignorerte `.claude/settings.local.json`), og de sju `Skill(superpowers:*)`-tillatelsene
  der er fjernet.
- I en ny økt i prosjektet injiseres ikke `using-superpowers`, og ingen `superpowers:`-skills er listet. Dette
  verifiseres via transkriptet til en `claude -p`-kjøring.
- Andre prosjekter (xDrip) er uberørt: brukerens globale `~/.claude/settings.json` er uendret.
- En backlog-oppgave «Evaluer superpowers-forsøket» med dato 2027-01-12 ligger i TODO.md, som egen oppgave
  ved siden av denne (som arkiveres som vanlig).

**2. Egne skills sier hva, ikke hvordan — der det er trygt**
- Ingen prosjekt-skill eller referansefil krever eller tillater en `superpowers:*`-skill. `todo`
  bruker `EnterWorktree` direkte, og spec-kriteriene står i `start-oppgave.md`.
- `deps`, `security-audit` og `ux-review` er skrevet om til: formål, prosjektspesifikk kontekst
  (det modellen *ikke* kan vite), hva en god rapport inneholder, og rapportformat. Generiske
  sjekklister som modellen kan selv, er fjernet. Kontekst som er utdatert, er rettet eller fjernet:
  `deps` nevner `googleapis` og `dotenv`, som er sjekket mot dagens `package.json`.
- `start-oppgave.md` gjør spec og plan proporsjonale: små oppgaver får én kort fil, og bare
  større oppgaver får separate dokumenter. Gatene (godkjenning før implementasjon, worktree,
  arkivering før commit) beholdes.
- Samlet linjetall for de omskrevne filene går merkbart ned. Ingen prosjektspesifikk regel
  forsvinner, verken fra CLAUDE.md eller fra en arkitekturdokumentasjon som skillen viser til.

**3. Utfallskontrollene beholdes uendret**
- `commit`, `quality-gate`, `review-loop`, `_shared/reviewer-prompt.md` og `helsesjekk` endres
  ikke i innhold. Unntaket er referanser til superpowers, hvis de finnes. Begrunnelsen er at disse
  sjekker *resultatet* (tester, dekning, uavhengig review, produksjonsstatus), og at git-mekanikken
  i `commit` er sikkerhetsgjerder (refs, worktree, push-guard), ikke stil.
- Beslutningen er dokumentert i memory, slik at senere økter ikke «forenkler» dem bort.

## Avgrensninger (non-goals)

- Superpowers avinstalleres ikke globalt, og brukerens globale CLAUDE.md endres ikke.
- `commit`, `quality-gate`, `review-loop` og `helsesjekk` skrives ikke om.
- Ingen token-måling eller målingsverktøy (se designvalg).
- Ingen endring i CI, workflows eller kjørende kode.

## Designvalg

- **Av per prosjekt, ikke per hook.** Claude Code kan ikke slå av én hook i en plugin. Alternativet
  `disableAllHooks` ville også slått av `git-guard.sh`. Å slå av pluginen i `settings.local.json`
  er lokalt, reversibelt og gitignorert, og det påvirker ikke xDrip.
- **Kvalitativ evaluering, ikke token-måling.** Selve injeksjonen er liten (~3,6 kB per økt, cachet).
  Effekten artikkelen beskriver er atferd: flere skill-kall, mer dokumentasjon og omarbeid i interaktive
  økter. Helsesjekken egner seg ikke som målestokk. Den kjører Sonnet, kaller aldri superpowers-skills,
  og prompten endret seg midt i perioden. Evalueringen er derfor en vurdering av interaktive økter
  etter fire uker: om noe ble savnet, om review-funn og omarbeid endret seg, og om øktene føltes lettere.
- **Skriv om der modellen kan mer enn oppskriften.** deps, security-audit og ux-review er
  generiske fagsjekklister. commit og quality-gate inneholder ting modellen ikke kan utlede selv
  (ref-regnskap, worktree-isolasjonens begrensninger), og de beholdes.
