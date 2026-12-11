import { parseProxySwitching, PROXY_SWITCHING_ENDPOINT } from '../arc/switching';
import { parseBody } from '../arc/transport';
import { getSettings, SETTINGS_KEY } from '../shared/storage';
import { getProxyRehearsals, PROXY_REHEARSALS_KEY, recordProxyRehearsal, resolveWatermark } from '../shared/watermarks';
import { renderWatermark } from './watermarkOverlay';

// Runs on every page, and does nothing on a page Lens has not selected a rehearsal for: it reads what Lens stored and
// draws or removes the watermark.
async function refresh(): Promise<void> {
    const [settings, proxyRehearsals] = await Promise.all([getSettings(), getProxyRehearsals()]);
    renderWatermark(document, resolveWatermark(settings, proxyRehearsals, location.origin));
}

// Behind AuthProxy the rehearsal is in AuthProxy's cookie, which can expire or be revalidated back to production
// without Lens knowing. The page asks AuthProxy once it loads, so the watermark never claims a rehearsal that is gone.
async function confirmWithProxy(): Promise<void> {
    const proxyRehearsals = await getProxyRehearsals();
    if (!(location.origin in proxyRehearsals)) {
        return;
    }

    const response = await fetch(PROXY_SWITCHING_ENDPOINT, { credentials: 'same-origin' });
    const switching = parseProxySwitching({ status: response.status, body: parseBody(await response.text()) });
    await recordProxyRehearsal(location.origin, switching ? switching.currentRehearsal : undefined);
}

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && (SETTINGS_KEY in changes || PROXY_REHEARSALS_KEY in changes)) {
        void refresh();
    }
});

void refresh();
confirmWithProxy().catch(error => console.warn('[Lens][Rehearsal] Could not confirm the rehearsal with AuthProxy', String(error)));
