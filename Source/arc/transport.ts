import { describeRefusal, readRefusal } from './refusals';

export interface TransportRequest {
    method?: 'GET' | 'POST';
    body?: unknown;
}

export interface TransportResponse {
    status: number;
    // The parsed JSON body, or undefined when there was none or it was not JSON (an HTML fallback page, say).
    body: unknown;
}

/**
 * How Lens reaches the application's `/.cratis` routes.
 *
 * Directly, the popup fetches the Arc host and adds the selected context as headers. Behind AuthProxy, the request is
 * made from inside the page: AuthProxy accepts its select endpoints only from a same-origin request carrying the
 * session cookie, and strips every context header Lens could add.
 */
export interface ArcTransport {
    readonly behindProxy: boolean;
    request(path: string, init?: TransportRequest): Promise<TransportResponse>;
}

export function parseBody(text: string): unknown {
    if (text.length === 0) {
        return undefined;
    }

    try {
        return JSON.parse(text) as unknown;
    } catch {
        return undefined;
    }
}

function join(baseUrl: string, path: string): string {
    return `${baseUrl.replace(/\/$/, '')}${path}`;
}

export function directTransport(baseUrl: string, headers: Record<string, string> = {}, redirect?: RequestRedirect): ArcTransport {
    return {
        behindProxy: false,
        async request(path, init = {}) {
            const hasBody = init.body !== undefined;
            const response = await fetch(join(baseUrl, path), {
                method: init.method ?? 'GET',
                redirect,
                headers: hasBody ? { ...headers, 'Content-Type': 'application/json' } : headers,
                body: hasBody ? JSON.stringify(init.body) : undefined,
            });
            return { status: response.status, body: parseBody(await response.text()) };
        },
    };
}

interface PageResponse {
    status: number;
    text: string;
}

// Runs in the page, so it must not reference anything outside itself.
async function fetchFromPage(url: string, method: string, body: string | null): Promise<PageResponse> {
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: body === null ? {} : { 'Content-Type': 'application/json' },
        body: body ?? undefined,
    });
    return { status: response.status, text: await response.text() };
}

export function pageTransport(tabId: number, pageOrigin: string): ArcTransport {
    return {
        behindProxy: true,
        async request(path, init = {}) {
            const [injection] = await chrome.scripting.executeScript({
                target: { tabId },
                func: fetchFromPage,
                args: [join(pageOrigin, path), init.method ?? 'GET', init.body === undefined ? null : JSON.stringify(init.body)],
            });
            const result = injection?.result as PageResponse | undefined;
            if (!result) {
                throw new Error(`Could not reach ${path} from the page`);
            }

            return { status: result.status, body: parseBody(result.text) };
        },
    };
}

// AuthProxy and Arc answer a rehearsal refusal with `{ "refusal": "<reason>" }` and other failures with
// `{ "error": "<reason>" }`. The reason is what the user needs to see.
export function readError(response: TransportResponse, action: string): string {
    const refusal = readRefusal(response.body);
    if (refusal !== undefined) {
        return `Could not ${action}: ${describeRefusal(refusal)}`;
    }

    const body = response.body as Record<string, unknown> | undefined;
    const reason = typeof body?.error === 'string' ? `: ${body.error}` : '';
    return `Could not ${action} (HTTP ${response.status}${reason})`;
}
