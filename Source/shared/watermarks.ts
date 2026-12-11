import { isRehearsalName } from '../arc/rehearsals';
import { getDirectSelection, selectionOrigin } from './requestHeaders';
import { ExtensionSettings } from './types';

// The origins Lens has found behind AuthProxy, with the rehearsal AuthProxy reports for each (null is production).
// Behind AuthProxy the selection lives in AuthProxy's sealed cookie, so this is only what Lens last saw; the page
// confirms it against `/.cratis/switching` whenever it loads.
export const PROXY_REHEARSALS_KEY = 'proxyRehearsals';

export type ProxyRehearsals = Record<string, string | null>;

function hostOf(value: string): string | null {
    try {
        return new URL(value).host;
    } catch {
        return null;
    }
}

/**
 * The rehearsal a page at the origin runs in, which the watermark shows, or null for production. Behind AuthProxy it
 * is what AuthProxy reports. Directly, it is what Lens itself sends, and Lens sends it only to the host its rules are
 * scoped to.
 */
export function resolveWatermark(settings: ExtensionSettings, proxyRehearsals: ProxyRehearsals, origin: string): string | null {
    if (origin in proxyRehearsals) {
        const rehearsal = proxyRehearsals[origin];
        return isRehearsalName(rehearsal) ? rehearsal : null;
    }

    const scope = selectionOrigin(settings);
    if (!scope || hostOf(scope) !== hostOf(origin)) {
        return null;
    }

    const { rehearsal } = getDirectSelection(settings);
    return isRehearsalName(rehearsal) ? rehearsal : null;
}

export async function getProxyRehearsals(): Promise<ProxyRehearsals> {
    const data = await chrome.storage.local.get(PROXY_REHEARSALS_KEY);
    const value = data[PROXY_REHEARSALS_KEY];
    return typeof value === 'object' && value !== null ? value as ProxyRehearsals : {};
}

// Undefined forgets the origin: it is no longer behind AuthProxy.
export async function recordProxyRehearsal(origin: string, rehearsal: string | null | undefined): Promise<void> {
    const current = await getProxyRehearsals();
    if (rehearsal === undefined ? !(origin in current) : current[origin] === rehearsal) {
        return;
    }

    const next = { ...current };
    if (rehearsal === undefined) {
        delete next[origin];
    } else {
        next[origin] = rehearsal;
    }

    await chrome.storage.local.set({ [PROXY_REHEARSALS_KEY]: next });
}
