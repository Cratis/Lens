export interface Claim {
    type: string;
    value: string;
}

export type OptionSource = 'custom' | 'arc';

export interface UserProfile {
    id: string;
    name: string;
    displayName: string;
    identityProvider: string;
    roles: string[];
    claims: Claim[];
    applicationProperties: Record<string, string>;
    identityDetails: Record<string, unknown>;
    imageUrl: string;
    source?: OptionSource;
}

export interface Tenant {
    id: string;
    name: string;
    description: string;
    imageUrl: string;
    source?: OptionSource;
}

/**
 * An extra HTTP header Lens sends to the app. `value` may use variables such as `{user.id}` (see `headerTemplates.ts`).
 * An entry from the backend (`source: 'arc'`) carries the backend's value as `defaultValue`; the developer may
 * override `value`, and a refresh keeps the override. A `custom` entry is the developer's own.
 */
export interface HeaderEntry {
    name: string;
    value: string;
    defaultValue?: string;
    description: string;
    source?: OptionSource;
}

/**
 * What Lens selects itself on an Arc host reached directly (a Development host, never behind AuthProxy), sent as the
 * `x-cratis-rehearsal` and `x-cratis-availability-overrides` headers. Empty is production and no overrides.
 */
export interface DirectSelection {
    rehearsal: string;
    /** The v1 bitset, encoded against the application's availability manifest. */
    availabilityOverrides: string;
}

export interface ExtensionSettings {
    users: UserProfile[];
    tenants: Tenant[];
    activeUserId: string;
    activeTenantId: string;
    tenantHeaderName: string;
    headers: HeaderEntry[];
    /** The backend sends its own identity headers (`headers`), so Lens leaves out the Microsoft ones. */
    replaceIdentityHeaders: boolean;
    arcBaseUrl: string;
    arcPageOrigin: string;
    /**
     * Keyed by the origin the headers are scoped to, so a rehearsal chosen for one application is never sent to
     * another one, which would refuse every request in a rehearsal it does not declare.
     */
    directSelections: Record<string, DirectSelection>;
}

export interface CommandIntrospectionMetadata {
    name: string;
    namespace: string;
    route: string;
    type: string;
    documentationSummary: string;
}

export interface QueryIntrospectionMetadata {
    name: string;
    namespace: string;
    route: string;
    type: string;
    documentationSummary: string;
}
