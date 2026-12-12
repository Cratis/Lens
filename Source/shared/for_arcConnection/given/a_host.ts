import { ChromeStub, installChromeStub } from '../../../testing/chromeStub';
import { ArcContextSnapshot } from '../../arc-context';

export const PAGE_ORIGIN = 'https://app.example.com';
export const TAB_ID = 7;

export interface HostRequest {
    url: string;
    method: string;
    headers: Record<string, string>;
    body: unknown;
}

export interface Host {
    chrome: ChromeStub;
    requests: HostRequest[];
}

const originalFetch = globalThis.fetch;

/**
 * A page open on an application, with the routes the host answers. A route it does not know answers the way a
 * single-page application's fallback does: 200 with HTML.
 */
export function aHost(routes: Record<string, { status: number; body: unknown }>): Host {
    const host: Host = { chrome: installChromeStub(), requests: [] };
    host.chrome.tabs = [{ id: TAB_ID, url: `${PAGE_ORIGIN}/orders`, active: true } as chrome.tabs.Tab];

    globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
        host.requests.push({
            url,
            method: init.method ?? 'GET',
            headers: (init.headers ?? {}) as Record<string, string>,
            body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
        });
        const route = routes[`${init.method ?? 'GET'} ${url}`];
        return route
            ? new Response(JSON.stringify(route.body), { status: route.status })
            : new Response('<!doctype html><html></html>', { status: 200 });
    }) as typeof fetch;

    return host;
}

export function lastRequest(host: Host): HostRequest {
    return host.requests[host.requests.length - 1];
}

export function restoreFetch(): void {
    globalThis.fetch = originalFetch;
}

export function aSnapshot(baseUrl: string = PAGE_ORIGIN): ArcContextSnapshot {
    return { isArcApplication: true, baseUrl, pageOrigin: PAGE_ORIGIN, configuration: null, capturedAt: 0 };
}
