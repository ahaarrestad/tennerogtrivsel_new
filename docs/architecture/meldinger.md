# Arkitektur: Meldinger (InfoBanner)

## Datofiltrering: Klient, IKKE byggetid

`active-messages.json.ts` returnerer **alle** meldinger uten datofiltrering. Filtrering skjer i `messageClient.js` ved runtime (`new Date()` mot `startDate`/`endDate`).

**Hvorfor:** Prosjektet bygges statisk (`output: 'static'`). Hvis API-ruten filtrerer ved byggetid, fryses resultatet i JSON-filen. Meldinger som utløper mellom bygg forblir synlige, og nye meldinger dukker ikke opp før neste bygg. Klient-side filtrering sikrer at meldinger alltid er oppdatert.

**VIKTIG:** Ikke flytt datofiltrering tilbake til API-ruten — dette er en bevisst arkitekturbeslutning, ikke en forglemmelse.

## Tom sluttdato = gjelder til den fjernes

En melding uten sluttdato er aktiv fra og med startdatoen, uten øvre grense — samme tolkning som admin-dashbordet («Uendelig»). Skjemaet gjør tom `endDate` om til `undefined` (`emptyToUndefined` i `src/scripts/optional-date.js`), API-et sender `endDate: null`, og `messageClient.js` hopper over sluttgrensen.

**Hvorfor:** `z.coerce.date()` gjør en tom YAML-verdi (`null`) om til 1970-01-01. Da ble meldinger uten sluttdato regnet som utløpt og aldri vist (kokevarselet 2026-12-02).
