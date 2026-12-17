import { AVAILABILITY_OVERRIDES_HEADER, isRehearsalName, REHEARSAL_HEADER } from '../arc/rehearsals';
import { interpolateHeaderValue } from './headerTemplates';
import { DirectSelection, ExtensionSettings, Tenant, UserProfile } from './types';

export const CLIENT_PRINCIPAL_ID_HEADER = 'X-MS-CLIENT-PRINCIPAL-ID';
export const CLIENT_PRINCIPAL_NAME_HEADER = 'X-MS-CLIENT-PRINCIPAL-NAME';
export const CLIENT_PRINCIPAL_HEADER = 'X-MS-CLIENT-PRINCIPAL';

function buildClientPrincipal(user: UserProfile): string {
    const identityDetails = user.identityDetails && typeof user.identityDetails === 'object'
        ? user.identityDetails
        : {};

    const principal = {
        identityProvider: user.identityProvider || 'aad',
        userId: user.id,
        userDetails: user.name,
        userRoles: user.roles.length > 0 ? user.roles : ['authenticated', 'anonymous'],
        claims: user.claims.map(claim => ({ typ: claim.type, val: claim.value })),
        ...identityDetails,
        ...user.applicationProperties,
    };

    return btoa(JSON.stringify(principal));
}

// Both callers build their headers here: the popup, which fetches Arc's own command/query surface, and the
// service worker, which rewrites the app's requests. They used to carry separate copies of this, and a
// divergence between them presents as "it works in Lens but not in my app" with nothing pointing at the cause.
export function buildIdentityHeaders(user: UserProfile): Record<string, string> {
    return {
        [CLIENT_PRINCIPAL_ID_HEADER]: user.id,
        [CLIENT_PRINCIPAL_NAME_HEADER]: user.name,
        [CLIENT_PRINCIPAL_HEADER]: buildClientPrincipal(user),
    };
}

export function buildTenantHeaders(tenant: Tenant, tenantHeaderName: string): Record<string, string> {
    if (!tenantHeaderName) {
        return {};
    }

    return { [tenantHeaderName]: tenant.id };
}

/**
 * The additional headers (from the backend, overridden or not, and the developer's own) with their variables filled
 * for the active user and tenant. Headers that cannot be filled are left out.
 */
export function buildAdditionalHeaders(settings: ExtensionSettings): Record<string, string> {
    const user = settings.users.find(_ => _.id === settings.activeUserId);
    const tenant = settings.tenants.find(_ => _.id === settings.activeTenantId);
    const context = { user, tenant, clientPrincipal: buildClientPrincipal };

    const headers: Record<string, string> = {};
    for (const header of settings.headers) {
        const name = header.name.trim();
        const value = interpolateHeaderValue(header.value, context);
        if (name.length > 0 && value !== undefined) {
            headers[name] = value;
        }
    }

    return headers;
}

function originOf(value: string): string | null {
    try {
        return value ? new URL(value).origin : null;
    } catch {
        return null;
    }
}

/**
 * The origin a direct selection is kept for: the page the developer is on, or the Arc host when no page is known.
 * It is the same scope the browser rules use, so the selection follows the rules.
 */
export function selectionOrigin(settings: ExtensionSettings): string | null {
    return originOf(settings.arcPageOrigin) ?? originOf(settings.arcBaseUrl);
}

export function getDirectSelection(settings: ExtensionSettings): DirectSelection {
    const origin = selectionOrigin(settings);
    // Settings written by an earlier Lens carry no selections at all.
    return (origin && settings.directSelections?.[origin]) || { rehearsal: '', availabilityOverrides: '' };
}

export function withDirectSelection(settings: ExtensionSettings, change: Partial<DirectSelection>): ExtensionSettings {
    const origin = selectionOrigin(settings);
    if (!origin) {
        return settings;
    }

    const next = { ...getDirectSelection(settings), ...change };
    const directSelections = { ...settings.directSelections };
    if (next.rehearsal.length === 0 && next.availabilityOverrides.length === 0) {
        delete directSelections[origin];
    } else {
        directSelections[origin] = next;
    }

    return { ...settings, directSelections };
}

/**
 * The rehearsal and availability overrides selected for the current origin. They are only ever honored by a host
 * reached directly in Development; AuthProxy strips both and writes its own.
 */
export function buildRehearsalHeaders(settings: ExtensionSettings): Record<string, string> {
    const selection = getDirectSelection(settings);
    return {
        ...(isRehearsalName(selection.rehearsal) ? { [REHEARSAL_HEADER]: selection.rehearsal } : {}),
        ...(selection.availabilityOverrides.startsWith('v1.') ? { [AVAILABILITY_OVERRIDES_HEADER]: selection.availabilityOverrides } : {}),
    };
}

function isTrustedPageOrigin(targetUrl: string, pageOrigin: string | null): boolean {
    return pageOrigin !== null && pageOrigin !== 'null' && originOf(targetUrl) === pageOrigin;
}

export function buildContextRequestOptions(
    settings: ExtensionSettings | null,
    targetUrl: string,
    pageOrigin: string | null): { headers: Record<string, string>; redirect?: RequestRedirect } {
    if (!settings) {
        return { headers: {} };
    }

    const user = settings.users.find(_ => _.id === settings.activeUserId);
    const tenant = settings.tenants.find(_ => _.id === settings.activeTenantId);

    // Saved headers can contain credentials. Trust only the page origin, and do not follow redirects with them.
    const additionalHeaders = isTrustedPageOrigin(targetUrl, pageOrigin) ? buildAdditionalHeaders(settings) : {};
    const rehearsalHeaders = buildRehearsalHeaders(settings);
    const hasSavedHeaders = Object.keys(additionalHeaders).some(name => !Object.prototype.hasOwnProperty.call(rehearsalHeaders, name));
    return {
        headers: {
            ...(user && !settings.replaceIdentityHeaders ? buildIdentityHeaders(user) : {}),
            ...(tenant ? buildTenantHeaders(tenant, settings.tenantHeaderName) : {}),
            ...additionalHeaders,
            ...rehearsalHeaders,
        },
        ...(hasSavedHeaders ? { redirect: 'error' } : {}),
    };
}
