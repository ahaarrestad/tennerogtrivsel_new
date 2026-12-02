# Meldinger uten sluttdato skal vises

Spec og plan i én fil (§0-snarvei: liten feilretting).

## Spec

**Problem:** En melding lagret uten sluttdato i admin blir aldri vist på nettsiden. Kokevarselet
2026-12-02 ble publisert uten sluttdato og vistes verken i banneret eller i meldingsboksen på
forsiden. Skjemaet i `src/content.config.ts` bruker `z.coerce.date()`, som gjør en tom verdi
(`null` fra YAML) om til 1970-01-01. `messageClient.js` regner da meldingen som utløpt. Admin-
dashbordet regner derimot tom sluttdato som «Uendelig» og viser meldingen som aktiv, så klinikken
tror den ligger ute.

**Krav / akseptansekriterier:**
- En melding uten sluttdato er aktiv fra og med startdatoen, uten øvre grense.
- `/api/active-messages.json` sender `endDate: null` for slike meldinger, ikke 1970.
- Meldinger med sluttdato oppfører seg som før.
- En melding med ugyldig dato regnes ikke som aktiv.

**Ikke med:** endringer i admin-skjemaet eller nytt design for meldingsboksen (boksen finnes i
`Forside.astro`).

## Plan

1. `src/scripts/optional-date.js`: `emptyToUndefined(v)` — `''`/`null`/`undefined` → `undefined`.
2. `src/content.config.ts`: `endDate: z.preprocess(emptyToUndefined, z.coerce.date().optional())`.
3. `src/pages/api/active-messages.json.ts`: `endDate: m.data.endDate ?? null`.
4. `src/scripts/messageClient.js`: mangler `endDate` → ingen øvre grense; ugyldig start/slutt → ikke aktiv.
5. `docs/architecture/meldinger.md`: tom sluttdato = gjelder til den fjernes.

**Tester:** `emptyToUndefined` (tom/null/undefined/dato), messageClient (`endDate: null` aktiv
etter start, ikke før; ugyldig dato ikke aktiv), API (`null` videre). Full kvalitetsport.

**Risiko:** Eldre meldinger uten sluttdato blir synlige igjen. På Drive gjelder det i dag bare
kokevarselet, som skal vises.
