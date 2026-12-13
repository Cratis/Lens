import { isRehearsalName } from './rehearsals';
import { normalizePermission, OverridePermission } from './overrideEncoding';
import { describeRefusal, OPERATOR_LOCK_CLOSED } from './refusals';
import { TransportResponse } from './transport';

export const PROXY_SWITCHING_ENDPOINT = '/.cratis/switching';
export const ME_ENDPOINT = '/.cratis/me';

// What AuthProxy reports at `GET /.cratis/switching`. Only AuthProxy answers it, so its presence is what tells Lens
// that the page is behind AuthProxy.
export interface ProxySwitching {
    tenant: string;
    rehearsal: string;
    user: string;
    currentRehearsal: string | null;
}

// What Arc reports at `GET /.cratis/me` for the caller.
export interface ArcSwitching {
    rehearsal: string | null;
    tenant: string;
    rehearsalSwitching: string;
    user: string;
    overrides: OverridePermission;
}

export interface SwitchingState {
    selectable: boolean;
    // Why it cannot be switched, when it cannot.
    reason?: string;
}

export interface SwitchingStatus {
    behindProxy: boolean;
    // Null is production.
    currentRehearsal: string | null;
    tenant: SwitchingState;
    rehearsal: SwitchingState;
    user: SwitchingState;
    overrides: OverridePermission;
    overridesReason?: string;
    // Why the application refused the rehearsal Lens sends itself to a host reached directly, if it did.
    rehearsalRefusal?: string;
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function rehearsalOrNull(value: unknown): string | null {
    return isRehearsalName(value) ? value : null;
}

export function parseProxySwitching(response: TransportResponse | null): ProxySwitching | null {
    const body = response?.status === 200 ? response.body as Record<string, unknown> | undefined : undefined;
    if (typeof body !== 'object' || body === null || body.proxy !== true) {
        return null;
    }

    return {
        tenant: text(body.tenant),
        rehearsal: text(body.rehearsal),
        user: text(body.user),
        currentRehearsal: rehearsalOrNull(body.currentRehearsal),
    };
}

// An Arc that predates rehearsals reports no `switching`; it reads as null, and Lens then behaves as it always has.
export function parseArcSwitching(response: TransportResponse | null): ArcSwitching | null {
    const body = response?.status === 200 ? response.body as Record<string, unknown> | undefined : undefined;
    const switching = typeof body === 'object' && body !== null ? body.switching as Record<string, unknown> | undefined : undefined;
    if (typeof switching !== 'object' || switching === null) {
        return null;
    }

    return {
        rehearsal: rehearsalOrNull(body!.rehearsal),
        tenant: text(switching.tenant),
        rehearsalSwitching: text(switching.rehearsal),
        user: text(switching.user),
        overrides: normalizePermission(switching.overrides),
    };
}

const SELECTABLE: SwitchingState = { selectable: true };

function fromArc(value: string, fixed: string, notAllowed: string): SwitchingState {
    switch (value) {
        case 'selectable':
            return SELECTABLE;
        case 'not-allowed':
            return { selectable: false, reason: notAllowed };
        default:
            return { selectable: false, reason: fixed };
    }
}

const REASONS = {
    userBehindProxy: 'AuthProxy signs you in, so the user is who you signed in as.',
    userFixed: 'The application runs in production, where the user is always who signed in.',
    tenantBehindProxy: 'Behind AuthProxy the tenant is chosen through its tenant selection, not by Lens.',
    tenantFixed: 'The application does not allow switching tenants (AllowTenantSwitching).',
    rehearsalOperator: `${describeRefusal(OPERATOR_LOCK_CLOSED)}: the operator has not opened it in AuthProxy (Rehearsals:Selection:Enabled).`,
    rehearsalNotAllowed: 'The application does not allow you to switch rehearsals (AllowRehearsalSwitching and its policy).',
    rehearsalNone: 'The application declares no rehearsals.',
    rehearsalUnknown: 'The application does not report rehearsals. It needs an Arc version with rehearsals.',
    overridesInProduction: 'Production always runs as declared. Select a rehearsal that allows overrides to try availability changes.',
    overridesNotInRehearsal: (rehearsal: string) => `The rehearsal ${rehearsal} does not allow you to override availability.`,
    overridesUnknown: 'The application does not report an override permission. It needs an Arc version with rehearsals.',
};

/**
 * What can be switched, and why not when it cannot. Behind AuthProxy both locks must be open: the operator's
 * (`/.cratis/switching`) and the application's (`/.cratis/me`). The user is never switched behind AuthProxy, which
 * always strips identity headers, and never in production.
 */
export function resolveSwitching(proxy: ProxySwitching | null, arc: ArcSwitching | null): SwitchingStatus {
    const behindProxy = proxy !== null;
    const currentRehearsal = proxy ? proxy.currentRehearsal : arc?.rehearsal ?? null;

    const user: SwitchingState = behindProxy
        ? { selectable: false, reason: REASONS.userBehindProxy }
        : arc ? fromArc(arc.user, REASONS.userFixed, REASONS.userFixed) : SELECTABLE;

    const tenant: SwitchingState = behindProxy
        ? { selectable: false, reason: REASONS.tenantBehindProxy }
        : arc ? fromArc(arc.tenant, REASONS.tenantFixed, REASONS.tenantFixed) : SELECTABLE;

    let rehearsal: SwitchingState;
    if (proxy && proxy.rehearsal !== 'selectable') {
        rehearsal = { selectable: false, reason: REASONS.rehearsalOperator };
    } else if (!arc) {
        rehearsal = { selectable: false, reason: REASONS.rehearsalUnknown };
    } else {
        rehearsal = fromArc(arc.rehearsalSwitching, REASONS.rehearsalNone, REASONS.rehearsalNotAllowed);
    }

    const overrides = arc?.overrides ?? 'none';
    return {
        behindProxy,
        currentRehearsal,
        tenant,
        rehearsal,
        user,
        overrides,
        overridesReason: overridesReasonFor(arc, currentRehearsal),
    };
}

/**
 * The application refused the rehearsal Lens sends to a host reached directly, so every request in it is refused. The
 * page runs in nothing until the user leaves it or picks another, and there is nothing to override.
 */
export function withRefusedRehearsal(status: SwitchingStatus, rehearsal: string, refusal: string): SwitchingStatus {
    return {
        ...status,
        currentRehearsal: rehearsal,
        rehearsalRefusal: refusal,
        overrides: 'none',
        overridesReason: `The application refuses the rehearsal ${rehearsal}: ${describeRefusal(refusal)}.`,
    };
}

/**
 * Why availability cannot be overridden, when it cannot. Outside Development only a rehearsal that allows overrides
 * for the caller does; production always runs as declared.
 */
function overridesReasonFor(arc: ArcSwitching | null, currentRehearsal: string | null): string | undefined {
    if (!arc) {
        return REASONS.overridesUnknown;
    }

    if (arc.overrides !== 'none') {
        return undefined;
    }

    return currentRehearsal === null ? REASONS.overridesInProduction : REASONS.overridesNotInRehearsal(currentRehearsal);
}
