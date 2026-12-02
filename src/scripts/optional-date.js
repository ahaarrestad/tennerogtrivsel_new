// Tom sluttdato i en melding betyr «gjelder til den fjernes». Uten dette gjør
// z.coerce.date() en tom YAML-verdi (null) om til 1970-01-01, og meldingen vises aldri.
export function emptyToUndefined(value) {
    return value === '' || value === null || value === undefined ? undefined : value;
}
