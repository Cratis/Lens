import { Tenant, UserProfile } from './types';

/**
 * The variables a header value may use. A value is text with `{variable}` placeholders, filled from the active user and
 * tenant when Lens builds the request headers. A header whose value uses a variable Lens cannot fill, or comes out empty,
 * is left out of the request rather than sent blank.
 */
export const HEADER_VARIABLES: { name: string; description: string }[] = [
    { name: 'user.id', description: 'The active user\'s id' },
    { name: 'user.name', description: 'The active user\'s name (user details)' },
    { name: 'user.displayName', description: 'The active user\'s display name' },
    { name: 'user.roles', description: 'The roles, comma separated' },
    { name: 'user.identityProvider', description: 'The identity provider' },
    { name: 'user.claims.<type>', description: 'The value of the claim of that type' },
    { name: 'user.details.<key>', description: 'A property of the user\'s identity details' },
    { name: 'user.clientPrincipal', description: 'The Microsoft client principal (base64 JSON)' },
    { name: 'tenant.id', description: 'The active tenant\'s id' },
    { name: 'tenant.name', description: 'The active tenant\'s name' },
];

const PLACEHOLDER = /\{([^{}]+)\}/g;

export interface HeaderContext {
    user?: UserProfile;
    tenant?: Tenant;
    /** The Microsoft client principal of the user, built by the caller (it is the one place that knows that shape). */
    clientPrincipal?: (user: UserProfile) => string;
}

function lookup(variable: string, context: HeaderContext): string | undefined {
    const { user, tenant } = context;
    const [scope, ...rest] = variable.trim().split('.');
    const path = rest.join('.');

    if (scope === 'tenant' && tenant) {
        if (path === 'id') return tenant.id;
        if (path === 'name') return tenant.name;
        return undefined;
    }

    if (scope !== 'user' || !user) {
        return undefined;
    }

    if (path === 'id') return user.id;
    if (path === 'name') return user.name;
    if (path === 'displayName') return user.displayName || user.name;
    if (path === 'identityProvider') return user.identityProvider;
    if (path === 'roles') return user.roles.join(',');
    if (path === 'clientPrincipal') return context.clientPrincipal?.(user);
    if (path.startsWith('claims.')) {
        const type = path.slice('claims.'.length);
        return user.claims.find(_ => _.type === type)?.value;
    }
    if (path.startsWith('details.')) {
        const key = path.slice('details.'.length);
        const value = user.identityDetails[key] ?? user.applicationProperties[key];
        return value === undefined || value === null ? undefined : String(value);
    }

    return undefined;
}

/** The value with its variables filled, or `undefined` when one cannot be filled or the result is blank. */
export function interpolateHeaderValue(template: string, context: HeaderContext): string | undefined {
    let missing = false;
    const result = template.replace(PLACEHOLDER, (_, variable: string) => {
        const value = lookup(variable, context);
        if (value === undefined) {
            missing = true;
            return '';
        }
        return value;
    });

    return missing || result.trim().length === 0 ? undefined : result;
}
