---
name: ux-review
description: "Use when the user says 'ux review', 'ux-gjennomgang', 'review design', 'sjekk UX', 'tilgjengelighet', 'a11y review', 'responsiv sjekk', or asks about the quality of a page's user experience. Also use when making visual or layout changes and you want to verify the result."
disable-model-invocation: false
allowed-tools: ["Read", "Glob", "Grep", "Bash(npx playwright*)", "Bash(npx axe*)", "Bash(npm run build*)", "Bash(bash .claude/skills/_shared/run-e2e.sh*)"]
---

# UX Review

**Formål:** vurdere om en side eller komponent er tydelig, tilgjengelig og troverdig for
pasientene til en tannklinikk, og gi en kort prioritert liste over hva som bør gjøres. Les bare.

**Scope:** sidene eller komponentene som er nevnt. Er ingen nevnt, ta siden det jobbes med i
oppgaven, og spør bare hvis det er uklart. Ved gjennomgang av hele nettstedet tas én side om
gangen.

## Det du ikke kan vite selv

- **Målgruppe:** pasienter i alle aldre og med ulik teknisk erfaring. Mange bruker mobil og
  ønsker å ringe eller bestille raskt. Tydelighet og tillit veier tyngre enn effekter.
- **Design-guiden** (`docs/designs/design-guide.md`) er normen. Les den før du foreslår visuelle
  endringer. Bruk bare semantiske token-klasser (`text-brand`, `bg-accent`), aldri hex-verdier
  eller Tailwind-fargeklasser (`text-slate-600`). Mangler et token, foreslå et nytt i
  `src/styles/global.css`. Fargetokens påvirker også adminpanelet, så forslag om tokenendring må
  nevne det.
- **Seksjonsbakgrunner** (`docs/architecture/seksjonsbakgrunner.md`): forsiden veksler
  brand og hvit via `variant`-prop, mens selvstendige sider alltid er hvite.
- **Stack:** Astro 7 statisk, Tailwind v4, komponenter i `src/components/`.
- **Automatisk a11y-sjekk:** `tests/accessibility.spec.ts` (axe). Kjør med
  `bash .claude/skills/_shared/run-e2e.sh accessibility --project=chromium`. `astro dev`
  backgrounder seg selv under en agent, og skriptet håndterer det.

## En god review

- tar utgangspunkt i koden og helst i den kjørende siden, ikke antakelser
- vurderer det som betyr noe for denne målgruppen: lesbarhet, kontrast, mobil og touch,
  tastatur og skjermleser, hvor lett det er å ringe eller bestille, og konsistens med resten av
  nettstedet
- foreslår konkrete endringer i tråd med design-guiden (filnavn, linje, token-klasser)
- sier hva som allerede fungerer, så det ikke blir endret ved et uhell

## Format

```
## UX Review: <side/komponent>
### Kritisk (må fikses)     — hindrer bruk eller tilgjengelighet
### Forbedring (bør fikses)
### Forslag (vurder)
### Bra allerede
```

Hvert punkt: **Hva** · **Hvor** · **Hvorfor** (effekt for brukeren) · **Hvordan**.
Avslutt med maks 5–7 tiltak, prioritert etter effekt per innsats.
