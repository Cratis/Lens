import { applyOverridesThroughProxy, AvailabilityOverrides } from '../arc/availability';
import { encodeOverrides, OverrideManifest, permittedOverrides } from '../arc/overrideEncoding';
import { fetchRehearsals, Rehearsal, selectRehearsalThroughProxy } from '../arc/rehearsals';
import { readRefusal, RehearsalRefusedError } from '../arc/refusals';
import {
    ArcSwitching,
    ME_ENDPOINT,
    ProxySwitching,
    parseArcSwitching,
    parseProxySwitching,
    PROXY_SWITCHING_ENDPOINT,
    resolveSwitching,
    SwitchingStatus,
    withRefusedRehearsal,
} from '../arc/switching';
import { ArcTransport, directTransport, pageTransport, TransportResponse } from '../arc/transport';
import { resolveBestTabForArcCapture } from './activeTab';
import { ArcContextSnapshot } from './arc-context';
import { buildContextRequestOptions, getDirectSelection, withDirectSelection } from './requestHeaders';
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
    const { baseUrl, pageOrigin } = snapshot;
    if (!snapshot.isArcApplication || !baseUrl) {
        return null;
    }

    const { tab } = await resolveBestTabForArcCapture();
    const tabId = tab?.id !== undefined && pageOrigin && originOf(tab.url) === pageOrigin ? tab.id : null;

    const inPage = tabId !== null && pageOrigin ? pageTransport(tabId, pageOrigin) : null;
    const proxy = inPage ? parseProxySwitching(await attempt(() => inPage.request(PROXY_SWITCHING_ENDPOINT))) : null;
    const connectDirectly = (requestSettings: ExtensionSettings) => {
        const { headers, redirect } = buildContextRequestOptions(requestSettings, baseUrl, pageOrigin);
        return directTransport(baseUrl, headers, redirect);
    };
    const transport = proxy && inPage ? inPage : connectDirectly(settings);

    if (inPage && pageOrigin) {
        await recordProxyRehearsal(pageOrigin, proxy ? proxy.currentRehearsal : undefined);
    }

    const me = await attempt(() => transport.request(ME_ENDPOINT));
    const application = proxy
        ? applicationBehindProxy(proxy, transport, me)
        : await applicationReachedDirectly(connectDirectly, settings, transport, me);

    const connection: ArcConnection = { transport: application.transport, tabId, pageOrigin, status: application.status, rehearsals: [] };
    await listRehearsals(connection, application.switching);
    return connection;
}

// What the application reports for the caller, and the transport that reaches it as the caller.
interface Application {
    transport: ArcTransport;
    switching: ArcSwitching | null;
    status: SwitchingStatus;
}

function applicationBehindProxy(proxy: ProxySwitching, transport: ArcTransport, me: TransportResponse | null): Application {
    const switching = parseArcSwitching(me);
    return { transport, switching, status: resolveSwitching(proxy, switching) };
}

/**
 * Directly, Lens sends the rehearsal itself, and the application refuses every request with it, `/.cratis/me` too, when
 * the caller may not run in it. The refusal is what the user needs to read; what the caller may do is then asked for in
 * production, so the user can leave the rehearsal or pick another.
 */
async function applicationReachedDirectly(
    connectDirectly: (settings: ExtensionSettings) => ArcTransport,
    settings: ExtensionSettings,
    transport: ArcTransport,
    me: TransportResponse | null): Promise<Application> {
    const selected = getDirectSelection(settings).rehearsal || null;
    const refusal = me?.status === 403 ? readRefusal(me.body) : undefined;
    if (selected !== null && refusal !== undefined) {
        const inProduction = connectDirectly(withDirectSelection(settings, { rehearsal: '' }));
        const switching = parseArcSwitching(await attempt(() => inProduction.request(ME_ENDPOINT)));
        return { transport: inProduction, switching, status: withRefusedRehearsal(resolveSwitching(null, switching), selected, refusal) };
    }

    const switching = parseArcSwitching(me);
    const status = resolveSwitching(null, switching);
    // What Lens sends itself, even when the application cannot report it.
    status.currentRehearsal ??= selected;
    return { transport, switching, status };
}

/**
 * Every declared rehearsal is listed while the application has any, the ones the caller cannot select too, so the
 * user can read why. The listing only fails visibly when switching is open; otherwise the reason is already shown.
 */
async function listRehearsals(connection: ArcConnection, arcSwitching: ArcSwitching | null): Promise<void> {
    if (!arcSwitching || arcSwitching.rehearsalSwitching === 'fixed') {
        return;
    }

    try {
        connection.rehearsals = await fetchRehearsals(connection.transport);
    } catch (error) {
        if (connection.status.rehearsal.selectable) {
            connection.rehearsalsError = error instanceof Error ? error.message : String(error);
        }
    }
}

/**
 * Switches the page into a rehearsal, or back to production with null. Behind AuthProxy, AuthProxy confirms it with
 * the application and keeps it for this browser, and the page is reloaded into it. Directly, it becomes a header the
 * browser rules send; the caller saves the settings it answers with, and the service worker reloads the page.
 */
export async function switchRehearsal(connection: ArcConnection, settings: ExtensionSettings, rehearsal: string | null): Promise<ExtensionSettings> {
    // The application has already said the caller cannot select it; sending it anyway would only get it refused.
    const listed = connection.rehearsals.find(_ => _.name.toLowerCase() === rehearsal?.toLowerCase());
    if (listed && listed.access !== 'selectable') {
        throw new RehearsalRefusedError(listed.access, `select the rehearsal ${listed.name}`);
    }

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
