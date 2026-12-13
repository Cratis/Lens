import { Rehearsal } from '../arc/rehearsals';
import { describeRefusal } from '../arc/refusals';
import { SwitchingStatus } from '../arc/switching';

export interface RehearsalOption {
    label: string;
    // Empty is production.
    value: string;
    title?: string;
    disabled: boolean;
    // Why it cannot be selected, when it cannot.
    reason?: string;
}

function reasonFor(status: SwitchingStatus, rehearsal: Rehearsal): string | undefined {
    if (!status.rehearsal.selectable) {
        return status.rehearsal.reason;
    }

    return rehearsal.access === 'selectable' ? undefined : describeRefusal(rehearsal.access);
}

/**
 * What the rehearsal selector offers: production first, then every declared rehearsal. One the caller cannot select is
 * listed but disabled, with the reason, so the user knows whom to ask. Leaving a rehearsal is always offered, even when
 * switching is closed, so a page is never stuck in one.
 */
export function rehearsalOptions(status: SwitchingStatus, rehearsals: Rehearsal[]): RehearsalOption[] {
    const options: RehearsalOption[] = [{ label: 'Production', value: '', disabled: false }];
    const current = status.currentRehearsal?.toLowerCase();
    for (const rehearsal of rehearsals) {
        const reason = rehearsal.name.toLowerCase() === current ? undefined : reasonFor(status, rehearsal);
        options.push({
            label: rehearsal.name,
            value: rehearsal.name,
            title: rehearsal.description || undefined,
            disabled: reason !== undefined,
            reason,
        });
    }

    if (status.currentRehearsal !== null && !options.some(_ => _.value.toLowerCase() === current)) {
        options.push({ label: status.currentRehearsal, value: status.currentRehearsal, disabled: false });
    }

    return options;
}
