export const WATERMARK_ID = 'cratis-lens-rehearsal-watermark';

export function watermarkLabel(rehearsal: string): string {
    return `REHEARSAL · ${rehearsal}`;
}

// Every element of the watermark lets the page be used through it: pointer-events none on each, since a page rule
// could otherwise switch them back on for an inner element. Set as important for the same reason.
export const OVERLAY_STYLE: Record<string, string> = {
    'position': 'fixed',
    'inset': '0',
    'z-index': '2147483647',
    'pointer-events': 'none',
    'user-select': 'none',
    'overflow': 'hidden',
    'display': 'flex',
    'align-items': 'center',
    'justify-content': 'center',
    'box-shadow': 'inset 0 0 0 4px rgba(220, 38, 38, 0.55)',
    'margin': '0',
    'padding': '0',
    'background': 'transparent',
};

export const DIAGONAL_STYLE: Record<string, string> = {
    'pointer-events': 'none',
    'transform': 'rotate(-30deg)',
    'white-space': 'nowrap',
    'font': '800 clamp(32px, 9vw, 128px)/1 system-ui, -apple-system, "Segoe UI", sans-serif',
    'letter-spacing': '0.08em',
    'color': 'rgba(220, 38, 38, 0.16)',
};

export const BADGE_STYLE: Record<string, string> = {
    'pointer-events': 'none',
    'position': 'absolute',
    'top': '0',
    'left': '50%',
    'transform': 'translateX(-50%)',
    'padding': '2px 12px',
    'border-radius': '0 0 6px 6px',
    'font': '700 12px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif',
    'letter-spacing': '0.06em',
    'color': '#ffffff',
    'background': 'rgba(220, 38, 38, 0.85)',
};

function styled(document: Document, style: Record<string, string>, text?: string): HTMLElement {
    const element = document.createElement('div');
    for (const [property, value] of Object.entries(style)) {
        element.style.setProperty(property, value, 'important');
    }
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}

/**
 * Shows a semi-transparent watermark over the whole page while it runs in a rehearsal, and removes it for production
 * (null). It hangs off the root element rather than the body, so a page that replaces its body keeps it.
 */
export function renderWatermark(document: Document, rehearsal: string | null): void {
    const existing = document.getElementById(WATERMARK_ID);
    if (rehearsal === null) {
        existing?.remove();
        return;
    }

    const label = watermarkLabel(rehearsal);
    if (existing?.getAttribute('data-rehearsal') === rehearsal) {
        return;
    }
    existing?.remove();

    const overlay = styled(document, OVERLAY_STYLE);
    overlay.id = WATERMARK_ID;
    overlay.setAttribute('data-rehearsal', rehearsal);
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-label', label);
    for (const style of [DIAGONAL_STYLE, BADGE_STYLE]) {
        const text = styled(document, style, label);
        text.setAttribute('aria-hidden', 'true');
        overlay.appendChild(text);
    }
    document.documentElement.appendChild(overlay);
}
