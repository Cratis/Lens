import type { AvailabilityOverrides, Switch } from './availability';

// What a caller may do with availability overrides. Narrow switches audiences and parts off only; widen switches them
// on and off. Suspensions are never overridable, at any level.
export type OverridePermission = 'none' | 'narrow' | 'widen';

// The ordered entries the override bits are indexed against, and their version, from `/.cratis/availability/model`.
export interface OverrideManifest {
    manifestVersion: string;
    entries: string[];
}

const AUDIENCE_PREFIX = 'audience:';
const PART_PREFIX = 'part:';
const ON = 0b01;
const OFF = 0b10;

export function normalizePermission(value: unknown): OverridePermission {
    return value === 'narrow' || value === 'widen' ? value : 'none';
}

export function allowedSwitches(permission: OverridePermission): Switch[] {
    switch (permission) {
        case 'widen':
            return ['auto', 'on', 'off'];
        case 'narrow':
            return ['auto', 'off'];
        default:
            return [];
    }
}

// Keeps only what the permission allows, as the application does: nothing, only what is switched off, or everything.
export function permittedOverrides(overrides: AvailabilityOverrides, permission: OverridePermission): AvailabilityOverrides {
    switch (permission) {
        case 'widen':
            return overrides;
        case 'narrow':
            return { ...overrides, enabledAudiences: [], enabledPaths: [] };
        default:
            return { enabledAudiences: [], disabledAudiences: [], enabledPaths: [], disabledPaths: [] };
    }
}

function base64Url(bytes: number[]): string {
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bitsFor(entry: string, overrides: AvailabilityOverrides): number {
    if (entry.startsWith(AUDIENCE_PREFIX)) {
        const audience = entry.slice(AUDIENCE_PREFIX.length);
        return overrides.disabledAudiences.includes(audience) ? OFF : overrides.enabledAudiences.includes(audience) ? ON : 0;
    }

    if (entry.startsWith(PART_PREFIX)) {
        const path = entry.slice(PART_PREFIX.length);
        return overrides.disabledPaths.includes(path) ? OFF : overrides.enabledPaths.includes(path) ? ON : 0;
    }

    return 0;
}

/**
 * Encodes overrides as the v1 bitset: two bits per manifest entry, in entry order, packed least significant bit first
 * (`00` none, `01` on, `10` off), as `v1.<manifestVersion>.<base64url without padding>` with trailing zero bytes left
 * out. Off wins over on. An audience or path the manifest does not list cannot be encoded and is left out.
 * Returns null when nothing is overridden, which clears the overrides.
 */
export function encodeOverrides(overrides: AvailabilityOverrides, manifest: OverrideManifest): string | null {
    const bytes = new Array<number>(Math.ceil(manifest.entries.length / 4)).fill(0);
    manifest.entries.forEach((entry, index) => {
        bytes[index >> 2] |= bitsFor(entry, overrides) << ((index & 3) * 2);
    });

    while (bytes.length > 0 && bytes[bytes.length - 1] === 0) {
        bytes.pop();
    }

    return bytes.length === 0 ? null : `v1.${manifest.manifestVersion}.${base64Url(bytes)}`;
}
