// src/scripts/messageClient.js
import { marked } from 'marked';
import DOMPurify from 'dompurify';

export async function getActiveMessage() {
    try {
        const response = await fetch('/api/active-messages.json');
        if (!response.ok) return null;

        const meldinger = await response.json();

        // Filtrering skjer på klienten — API-et returnerer alle meldinger
        // fordi statisk bygg fryser JSON ved byggetid.
        const now = new Date();
        const aktiv = meldinger.find((m) => {
            const start = new Date(m.startDate);
            start.setHours(0, 0, 0, 0);
            if (Number.isNaN(start.getTime()) || now < start) return false;
            // Mangler sluttdato, gjelder meldingen til den fjernes
            if (!m.endDate) return true;
            const end = new Date(m.endDate);
            end.setHours(23, 59, 59, 999);
            return now <= end; // ugyldig dato gir NaN → false
        });

        if (aktiv) {
            // Vi vasker og formaterer her, så slipper vi å gjøre det i hver komponent
            return {
                ...aktiv,
                htmlContent: DOMPurify.sanitize(marked.parse(aktiv.content))
            };
        }
        return null;
    } catch (err) {
        console.error("Feil ved henting av meldinger:", err);
        return null;
    }
}