import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getActiveMessage } from '../messageClient.js';

// Mock marked
vi.mock('marked', () => ({
    marked: { parse: vi.fn((markdown) => `<html>${markdown}</html>`) }
}));

vi.mock('dompurify');

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('messageClient.js', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2026-02-15T12:00:00') });
        vi.clearAllMocks();
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('skal hente aktiv melding og formatere med marked', async () => {
        const now = new Date();
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        const tomorrow = new Date(now);
        tomorrow.setDate(now.getDate() + 1);

        const mockApiResponse = [
            {
                title: 'Viktig melding',
                content: 'Dette er linje 1' + String.fromCharCode(10) + 'Linje 2',
                startDate: yesterday.toISOString(),
                endDate: tomorrow.toISOString()
            }
        ];

        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockApiResponse)
        });

        const result = await getActiveMessage();

        expect(mockFetch).toHaveBeenCalledWith('/api/active-messages.json');
        expect(result).not.toBeNull();
        expect(result.title).toBe('Viktig melding');
        expect(result.htmlContent).toContain('<html>Dette er linje 1\nLinje 2</html>');
    });

    it('skal filtrere ut meldinger med utgått endDate', async () => {
        const mockApiResponse = [
            {
                title: 'Utgått melding',
                content: 'Gammel',
                startDate: '2020-01-01',
                endDate: '2020-01-31'
            }
        ];

        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockApiResponse)
        });

        const result = await getActiveMessage();
        expect(result).toBeNull();
    });

    it('skal filtrere ut meldinger med fremtidig startDate', async () => {
        const mockApiResponse = [
            {
                title: 'Fremtidig melding',
                content: 'Kommer snart',
                startDate: '2099-01-01',
                endDate: '2099-12-31'
            }
        ];

        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockApiResponse)
        });

        const result = await getActiveMessage();
        expect(result).toBeNull();
    });

    it('skal kun returnere aktive meldinger (innenfor dato-intervall)', async () => {
        const now = new Date();
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        const tomorrow = new Date(now);
        tomorrow.setDate(now.getDate() + 1);

        const mockApiResponse = [
            {
                title: 'Utgått',
                content: 'Gammel melding',
                startDate: '2020-01-01',
                endDate: '2020-01-31'
            },
            {
                title: 'Aktiv melding',
                content: 'Aktiv innhold',
                startDate: yesterday.toISOString(),
                endDate: tomorrow.toISOString()
            },
            {
                title: 'Fremtidig',
                content: 'Kommende',
                startDate: '2099-01-01',
                endDate: '2099-12-31'
            }
        ];

        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockApiResponse)
        });

        const result = await getActiveMessage();
        expect(result).not.toBeNull();
        expect(result.title).toBe('Aktiv melding');
    });

    it('skal bruke start-of-day og end-of-day for datofiltrering', async () => {
        // Bruker statisk dato for å unngå midnatt-problemer med tidssoner
        vi.setSystemTime(new Date('2025-06-15T12:00:00'));

        const mockApiResponse = [
            {
                title: 'Dagens melding',
                content: 'Vises hele dagen',
                startDate: '2025-06-15',
                endDate: '2025-06-15'
            }
        ];

        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve(mockApiResponse)
        });

        const result = await getActiveMessage();
        expect(result).not.toBeNull();
        expect(result.title).toBe('Dagens melding');
    });

    it('skal returnere null hvis ingen meldinger finnes i API-svaret', async () => {
        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([])
        });

        const result = await getActiveMessage();

        expect(result).toBeNull();
    });

    it('skal returnere null og logge feil hvis fetch feiler', async () => {
        mockFetch.mockResolvedValue({
            ok: false
        });

        const result = await getActiveMessage();

        expect(result).toBeNull();
    });

    it.each([
        ['null', null],
        ['tom streng', ''],
        ['mangler', undefined],
    ])('melding uten sluttdato (%s) er aktiv fra startdatoen', async (_navn, endDate) => {
        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([{ title: 'Kokevarsel', content: 'Tekst', startDate: '2026-02-15', endDate }])
        });

        const result = await getActiveMessage();

        expect(result?.title).toBe('Kokevarsel');
    });

    it('melding uten sluttdato er ikke aktiv før startdatoen', async () => {
        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([{ title: 'Senere', content: 'x', startDate: '2026-02-16', endDate: null }])
        });

        expect(await getActiveMessage()).toBeNull();
    });

    it.each([
        ['ugyldig startdato', { startDate: 'tull', endDate: '2026-12-31' }],
        ['ugyldig sluttdato', { startDate: '2026-01-01', endDate: 'tull' }],
    ])('%s gir ingen aktiv melding', async (_navn, datoer) => {
        mockFetch.mockResolvedValue({
            ok: true,
            json: () => Promise.resolve([{ title: 'Feil', content: 'x', ...datoer }])
        });

        expect(await getActiveMessage()).toBeNull();
    });

    it('skal håndtere nettverksfeil (exception)', async () => {
        mockFetch.mockRejectedValue(new Error('Network error'));

        const result = await getActiveMessage();

        expect(result).toBeNull();
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Feil ved henting av meldinger'), expect.any(Error));
    });
});
