// Why a rehearsal cannot be selected, as the application (`access` in `/.cratis/rehearsals`, `refusal` in a 403) and
// AuthProxy (`refusal` from `/.cratis/select-rehearsal`) report it. They are external wire values, so they stay strings.
export type RehearsalAccess = 'selectable' | 'not-available' | 'forbidden';

export const NOT_AVAILABLE = 'not-available';
export const FORBIDDEN = 'forbidden';
export const OPERATOR_LOCK_CLOSED = 'operator-lock-closed';

// A refusal is kebab-case. A value the application or AuthProxy adds later is still shown, as it is.
const REFUSAL = /^[a-z][a-z0-9-]{0,63}$/;

// What AuthProxy answered before it reported refusals, in `error`.
const LEGACY_REFUSALS: Record<string, string> = {
    'disabled-by-operator': OPERATOR_LOCK_CLOSED,
};

/**
 * What the user should read for a refusal. Availability is the operator's to grant, a policy is the application
 * owner's, and the operator lock is the environment's: each sends the user to someone else.
 */
export const REFUSAL_REASONS: Record<string, string> = {
    [NOT_AVAILABLE]: 'Not available to you - ask the operator',
    [FORBIDDEN]: 'Not permitted - ask the application owner',
    [OPERATOR_LOCK_CLOSED]: 'Rehearsal selection is closed for this environment',
    'switching-not-allowed': 'The application does not allow switching rehearsals',
    undeclared: 'The application does not declare this rehearsal',
    'not-proven': 'The application did not get the rehearsal from a trusted source',
    'not-allowed': 'Not permitted to override availability here',
};

export function describeRefusal(refusal: string): string {
    return REFUSAL_REASONS[refusal] ?? `Refused (${refusal})`;
}

// An Arc that predates rehearsal access reports no `access`: the rehearsal is offered, and the application decides.
// An access Lens does not know is not offered.
export function normalizeAccess(value: unknown): RehearsalAccess {
    if (value === undefined || value === 'selectable') {
        return 'selectable';
    }

    return value === NOT_AVAILABLE ? NOT_AVAILABLE : FORBIDDEN;
}

/**
 * The refusal in a refused answer's body: `{ "refusal": "..." }`, or what an earlier AuthProxy answered in `error`.
 * Undefined when the body names none.
 */
export function readRefusal(body: unknown): string | undefined {
    if (typeof body !== 'object' || body === null) {
        return undefined;
    }

    const { refusal, error } = body as Record<string, unknown>;
    if (typeof refusal === 'string' && REFUSAL.test(refusal)) {
        return refusal;
    }

    return typeof error === 'string' ? LEGACY_REFUSALS[error] : undefined;
}

export class RehearsalRefusedError extends Error {
    constructor(readonly refusal: string, action: string) {
        super(`Could not ${action}: ${describeRefusal(refusal)}`);
        this.name = 'RehearsalRefusedError';
    }
}
