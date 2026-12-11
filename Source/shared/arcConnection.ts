import { applyOverridesThroughProxy, AvailabilityOverrides } from '../arc/availability';
import { encodeOverrides, OverrideManifest, permittedOverrides } from '../arc/overrideEncoding';
import { fetchRehearsals, Rehearsal, selectRehearsalThroughProxy } from '../arc/rehearsals';
import {
    ME_ENDPOINT,
    parseArcSwitching,
    parseProxySwitching,
    PROXY_SWITCHING_ENDPOINT,
    resolveSwitching,
    SwitchingStatus,
} from '../arc/switching';
import { ArcTransport, directTransport, pageTransport, TransportResponse } from '../arc/transport';
import { resolveBestTabForArcCapture } from './activeTab';
import { ArcContextSnapshot } from './arc-context';
import { buildContextRequestHeaders, getDirectSelection, withDirectSelection } from './requestHeaders';
import { ExtensionSettings } from './types';
import { recordProxyRehearsal } from './watermarks';

/**
 * How Lens talks to the application on the page, and what it may switch there.
 */
export interface ArcConnection {
    transport: ArcTransport;
    tabId: number | null;
    pageOrigin: string | null;
    status: SwitchingStatus;
    rehearsals: Rehearsal[];
    rehearsalsError?: string;
}

function originOf(url: string | undefined): string | null {
    try {
        return url ? new URL(url).origin : null;
    } catch {
        return null;
    }
}

async function attempt(request: () => Promise<TransportResponse>): Promise<TransportResponse | null> {
    try {
        return await request();
    } catch {
        return null;
    }
}

/**
 * Finds out whether the page is behind AuthProxy, which only AuthProxy can answer at `/.cratis/switching`, and then
 * what the application lets this caller switch at `/.cratis/me`.
 */
export async function connectToArc(snapshot: ArcContextSnapshot, settings: ExtensionSettings): Promise<ArcConnection | null> {
    if (!snapshot.isArcApplication || !snapshot.baseUrl) {
        return null;
    }

    const { tab } = await resolveBestTabForArcCapture();
    const pageOrigin = snapshot.pageOrigin;
    const tabId = tab?.id !== undefined && pageOrigin && originOf(tab.url) === pageOrigin ? tab.id : null;

    const inPage = tabId !== null && pageOrigin ? pageTransport(tabId, pageOrigin) : null;
    const proxy = inPage ? parseProxySwitching(await attempt(() => inPage.request(PROXY_SWITCHING_ENDPOINT))) : null;
    const transport = proxy && inPage ? inPage : directTransport(snapshot.baseUrl, buildContextRequestHeaders(settings));

    if (inPage && pageOrigin) {
        await recordProxyRehearsal(pageOrigin, proxy ? proxy.currentRehearsal : undefined);
    }

    const status = resolveSwitching(proxy, parseArcSwitching(await attempt(() => transport.request(ME_ENDPOINT))));
    if (!proxy && status.currentRehearsal === null) {
        // What Lens sends itself, even when the application refuses it and so cannot report it.
        status.currentRehearsal = getDirectSelection(settings).rehearsal || null;
    }

    const connection: ArcConnection = { transport, tabId, pageOrigin, status, rehearsals: [] };
    if (status.rehearsal.selectable) {
        try {
            connection.rehearsals = await fetchRehearsals(transport);
        } catch (error) {
            connection.rehearsalsError = error instanceof Error ? error.message : String(error);
        }
    }

    return connection;
}

/**
 * Switches the page into a rehearsal, or back to production with null. Behind AuthProxy, AuthProxy confirms it with
 * the application and keeps it for this browser, and the page is reloaded into it. Directly, it becomes a header the
 * browser rules send; the caller saves the settings it answers with, and the service worker reloads the page.
 */
export async function switchRehearsal(connection: ArcConnection, settings: ExtensionSettings, rehearsal: string | null): Promise<ExtensionSettings> {
    if (!connection.transport.behindProxy) {
        return withDirectSelection(settings, { rehearsal: rehearsal ?? '' });
    }

    const selected = await selectRehearsalThroughProxy(connection.transport, rehearsal);
    if (connection.pageOrigin) {
        await recordProxyRehearsal(connection.pageOrigin, selected);
    }
    if (connection.tabId !== null) {
        await chrome.tabs.reload(connection.tabId);
    }

    return settings;
}

export interface AppliedOverrides {
    // What is in force: only what the permission allows.
    overrides: AvailabilityOverrides;
    settings: ExtensionSettings;
}

/**
 * Applies availability overrides for this browser only, encoded as the v1 bitset and limited to what the permission
 * allows. Behind AuthProxy they are posted to AuthProxy; directly they become a header the browser rules send.
 */
export async function applyOverrides(
    connection: ArcConnection,
    settings: ExtensionSettings,
    overrides: AvailabilityOverrides,
    manifest: OverrideManifest): Promise<AppliedOverrides> {
    const permitted = permittedOverrides(overrides, connection.status.overrides);
    const encoded = encodeOverrides(permitted, manifest);
    if (connection.transport.behindProxy) {
        await applyOverridesThroughProxy(connection.transport, encoded);
        return { overrides: permitted, settings };
    }

    return { overrides: permitted, settings: withDirectSelection(settings, { availabilityOverrides: encoded ?? '' }) };
}
