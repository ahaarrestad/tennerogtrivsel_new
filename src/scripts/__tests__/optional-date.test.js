import { describe, it, expect } from 'vitest';
import { z } from 'astro/zod';
import { emptyToUndefined } from '../optional-date.js';

describe('emptyToUndefined', () => {
    it.each([
        ['tom streng', ''],
        ['null', null],
        ['undefined', undefined],
    ])('%s blir undefined', (_navn, verdi) => {
        expect(emptyToUndefined(verdi)).toBeUndefined();
    });

    it('beholder en dato uendret', () => {
        const dato = new Date('2026-12-09');
        expect(emptyToUndefined(dato)).toBe(dato);
        expect(emptyToUndefined('2026-12-09')).toBe('2026-12-09');
    });

    it('gir ingen 1970-dato i meldingsskjemaet når sluttdatoen er tom', () => {
        const endDate = z.preprocess(emptyToUndefined, z.coerce.date().optional());
        expect(endDate.parse(null)).toBeUndefined();
        expect(endDate.parse('')).toBeUndefined();
        expect(endDate.parse('2026-12-09')).toEqual(new Date('2026-12-09'));
    });
});
