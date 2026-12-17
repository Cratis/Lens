import { buildAdditionalHeaders, buildIdentityHeaders, buildRehearsalHeaders, buildTenantHeaders } from '../shared/requestHeaders';
import { ExtensionSettings } from '../shared/types';

export const RULE_USER_HEADERS = 1;
export const RULE_TENANT_HEADER = 2;
export const RULE_ADDITIONAL_HEADERS = 3;
export const RULE_REHEARSAL_HEADERS = 4;

// The same headers for the application's own pages: a rule id plus this offset.
export const DOCUMENT_RULE_OFFSET = 10;

// Null when no usable Arc host is configured, and the caller then installs no rules at all. Never fall back to
// a wildcard: host_permissions is <all_urls>, so a '*' filter attaches the impersonation headers to every XHR
// to every site the user browses. An unconfigured dev tool must do nothing, not broadcast an identity.
function buildUrlFilter(settings: ExtensionSettings): string | null {
    if (!settings.arcBaseUrl) {
        return null;
    }

    try {
        return `||${new URL(settings.arcBaseUrl).host}`;
    } catch {
        return null;
    }
}

function getHttpUrl(baseUrl: string): URL | null {
    try {
        const url = new URL(baseUrl);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
    } catch {
        return null;
    }
}

function narrowRehearsalRequestCondition(
    { urlFilter: _urlFilter, ...requestScope }: chrome.declarativeNetRequest.RuleCondition,
    apiUrl: URL): chrome.declarativeNetRequest.RuleCondition {
    // Match the WebSocket handshake as well as HTTP, without allowing a different host or port.
    const schemes = apiUrl.protocol === 'https:' ? 'https|wss' : 'http|ws';
    const host = apiUrl.host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { ...requestScope, regexFilter: `^(${schemes})://${host}/` };
}

function getHost(url: string): string | null {
    try {
        return new URL(url).hostname;
    } catch {
        return null;
    }
}

export function buildCondition(settings: ExtensionSettings): chrome.declarativeNetRequest.RuleCondition | null {
    // WebSocket covers the handshake of an observable-query transport that runs over a socket (Arc's WebSocket hub).
    // Without it the socket is opened anonymously and every live query on the page is refused.
    const resourceTypes = [
        chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
        chrome.declarativeNetRequest.ResourceType.WEBSOCKET,
    ];

    const initiatorHost = settings.arcPageOrigin ? getHost(settings.arcPageOrigin) : null;
    if (initiatorHost) {
        return {
            urlFilter: '*',
            initiatorDomains: [initiatorHost],
            resourceTypes,
        };
    }

    const urlFilter = buildUrlFilter(settings);
    if (!urlFilter) {
        return null;
    }

    return { urlFilter, resourceTypes };
}

// A server-rendered application (Phoenix LiveView, Razor, Blazor Server) is authorised on the request for the page
// itself, before any script runs, so the navigation needs the selected context as well. It is scoped to the origin
// of the page the developer is on (or the configured Arc host), never a wildcard, for the same reason as above.
export function buildDocumentCondition(settings: ExtensionSettings): chrome.declarativeNetRequest.RuleCondition | null {
    const origin = settings.arcPageOrigin || settings.arcBaseUrl;
    if (!origin) {
        return null;
    }

    try {
        return {
            urlFilter: `||${new URL(origin).host}`,
            resourceTypes: [chrome.declarativeNetRequest.ResourceType.MAIN_FRAME],
        };
    } catch {
        return null;
    }
}

function narrowRehearsalDocumentCondition(
    settings: ExtensionSettings,
    documentCondition: chrome.declarativeNetRequest.RuleCondition | null,
    apiUrl: URL): chrome.declarativeNetRequest.RuleCondition | null {
    // Never extend the page navigation rule to an API on a different origin.
    const pageUrl = getHttpUrl(settings.arcPageOrigin || settings.arcBaseUrl);
    return documentCondition && pageUrl?.origin === apiUrl.origin
        ? { ...documentCondition, urlFilter: `|${apiUrl.origin}/` }
        : null;
}

function toModifyHeadersRule(
    id: number,
    headers: Record<string, string>,
    condition: chrome.declarativeNetRequest.RuleCondition): chrome.declarativeNetRequest.Rule {
    return {
        id,
        priority: 1,
        action: {
            type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
            requestHeaders: Object.entries(headers).map(([header, value]) => ({
                header,
                operation: chrome.declarativeNetRequest.HeaderOperation.SET,
                value,
            })),
        },
        condition: { ...condition },
    };
}

/**
 * The dynamic rules that carry the selected context onto the app's requests. Returns an empty list whenever
 * there is nothing safe to scope the rules to, so an unconfigured extension installs nothing at all.
 */
export function buildHeaderRules(settings: ExtensionSettings): chrome.declarativeNetRequest.Rule[] {
    const condition = buildCondition(settings);
    if (!condition) {
        return [];
    }

    const documentCondition = buildDocumentCondition(settings);
    const rules: chrome.declarativeNetRequest.Rule[] = [];
    const documentRules: chrome.declarativeNetRequest.Rule[] = [];
    const add = (
        id: number,
        headers: Record<string, string>,
        requestCondition = condition,
        navigationCondition = documentCondition) => {
        rules.push(toModifyHeadersRule(id, headers, requestCondition));
        if (navigationCondition) {
            documentRules.push(toModifyHeadersRule(id + DOCUMENT_RULE_OFFSET, headers, navigationCondition));
        }
    };
    const user = settings.users.find(_ => _.id === settings.activeUserId);
    const tenant = settings.tenants.find(_ => _.id === settings.activeTenantId);

    if (user && !settings.replaceIdentityHeaders) {
        add(RULE_USER_HEADERS, buildIdentityHeaders(user));
    }

    const tenantHeaders = tenant ? buildTenantHeaders(tenant, settings.tenantHeaderName) : {};
    if (Object.keys(tenantHeaders).length > 0) {
        add(RULE_TENANT_HEADER, tenantHeaders);
    }

    const additionalHeaders = buildAdditionalHeaders(settings);
    if (Object.keys(additionalHeaders).length > 0) {
        add(RULE_ADDITIONAL_HEADERS, additionalHeaders);
    }

    const rehearsalHeaders = buildRehearsalHeaders(settings);
    const apiUrl = getHttpUrl(settings.arcBaseUrl);
    if (apiUrl && Object.keys(rehearsalHeaders).length > 0) {
        add(
            RULE_REHEARSAL_HEADERS,
            rehearsalHeaders,
            narrowRehearsalRequestCondition(condition, apiUrl),
            narrowRehearsalDocumentCondition(settings, documentCondition, apiUrl));
    }

    return [...rules, ...documentRules];
}
