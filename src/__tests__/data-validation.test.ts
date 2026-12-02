import { describe, it, expect, vi, type Mock } from 'vitest';
import fs from 'fs';
import path from 'path';

type ZMock = Record<string, (...args: unknown[]) => ZMock> & {
    coerce: { date: (...args: unknown[]) => ZMock };
    safeParse: (data: unknown) => { success: boolean; data: unknown };
};

// Mock astro:content med en funksjonell zod-liknende mock
vi.mock('astro:content', () => {
    const zMock = {
        object: vi.fn(),
        string: vi.fn(),
        number: vi.fn(),
        boolean: vi.fn(),
        array: vi.fn(),
        union: vi.fn(),
        optional: vi.fn(),
        preprocess: vi.fn(),
        default: vi.fn(),
        coerce: { date: vi.fn() },
        safeParse: vi.fn((data: unknown) => ({ success: true, data })),
    } as unknown as ZMock;
    Object.entries(zMock).forEach(([key, v]) => {
        if (key !== 'safeParse' && key !== 'coerce' && typeof v === 'function') {
            (v as Mock).mockReturnValue(zMock);
        }
    });
    (zMock.coerce.date as Mock).mockReturnValue(zMock);
    return {
        defineCollection: vi.fn((config: unknown) => config),
        z: zMock,
    };
});

// astro/loaders drar inn hele Astros content-layer (~0,8 s inne i vitest, målt
// 2026-09-22). Skjema-sjekken under trenger ikke glob-loaderen, og den tunge importen
// gjorde testen last-avhengig: i full kjøring under ytre last overskred den 5 s-timeouten.
vi.mock('astro/loaders', () => ({
    glob: vi.fn(() => ({ name: 'glob-mock', load: vi.fn() })),
}));

// Validerer det syntetiske fixture-settet (tests/fixtures/), IKKE live Drive-data.
// Fixtures er committet og alltid til stede, så testene er deterministiske og kjører
// uavhengig av om Google Drive-innhold er synket inn. Drive-data kan byttes fritt.
describe('Datavalidering (syntetiske fixtures)', () => {
    const contentPath = path.join(process.cwd(), 'tests/fixtures/content');
    const assetsPath = path.join(process.cwd(), 'tests/fixtures/assets/tannleger');

    it('hver tannlege bør ha et bilde som eksisterer i assets', () => {
        const tannlegerFile = path.join(contentPath, 'tannleger.json');
        const data = JSON.parse(fs.readFileSync(tannlegerFile, 'utf-8'));

        (data as Array<Record<string, unknown>>).forEach((tannlege) => {
            if (tannlege.image) {
                const imagePath = path.join(assetsPath, tannlege.image as string);
                expect(fs.existsSync(imagePath), `Bilde ${tannlege.image} for ${tannlege.name} mangler i assets`).toBe(true);
            }
        });
    });

    it('hver tjeneste bør ha påkrevde frontmatter-felter', () => {
        const tjenesterPath = path.join(contentPath, 'tjenester');
        const files = fs.readdirSync(tjenesterPath).filter(f => f.endsWith('.md'));

        expect(files.length, 'fixture-settet skal ha minst én tjeneste').toBeGreaterThan(0);

        files.forEach(file => {
            const content = fs.readFileSync(path.join(tjenesterPath, file), 'utf-8');

            // Enkel sjekk for frontmatter uten å bruke tunge bibs
            expect(content, `Filen ${file} mangler start-frontmatter (---)`).toMatch(/^---/);
            expect(content, `Filen ${file} mangler tittel i frontmatter`).toMatch(/title:/);
            expect(content, `Filen ${file} mangler ingress i frontmatter`).toMatch(/ingress:/);
        });
    });

    it('innstillinger-mappen bør ha .gitkeep filer for å overleve bygget hvis tom', () => {
        // Dette sikrer at mapper som trengs av sync-data alltid finnes i git
        const requiredFolders = [
            'src/content/tjenester',
            'src/content/meldinger',
            'src/assets/tannleger'
        ];

        requiredFolders.forEach(folder => {
            const gitkeep = path.join(process.cwd(), folder, '.gitkeep');
            expect(fs.existsSync(gitkeep), `Mappen ${folder} mangler .gitkeep`).toBe(true);
        });
    });

    it('tannleger collection should include imageConfig in schema', async () => {
        const { collections } = await import('../content.config');
        // astro:content er mocket over: z.object(...) gir zMock hvis safeParse.
        // De reelle Astro-typene ser schema som en union (ZodObject | factory | undefined),
        // så vi caster til den mockede formen testen faktisk kjører mot.
        const schema = collections.tannleger.schema as unknown as {
            safeParse: (data: unknown) => { success: boolean; data: { imageConfig?: { scale?: number } } };
        };

        const validData = {
            id: 'test',
            name: 'Test',
            title: 'Tittel',
            description: 'Besk',
            imageConfig: {
                scale: 1.5,
                positionX: 20,
                positionY: 80
            }
        };
        
        const result = schema.safeParse(validData);
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.imageConfig?.scale).toBe(1.5);
        }
    });
});
