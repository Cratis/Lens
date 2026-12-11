import { Rehearsal } from '../arc/rehearsals';
import { SwitchingStatus } from '../arc/switching';

export interface RehearsalOption {
    label: string;
    // Empty is production.
    value: string;
    title?: string;
}

/**
 * What the rehearsal selector offers: production first, then the declared rehearsals while switching is open. Leaving
 * a rehearsal is always offered, even when switching is closed, so a page is never stuck in one.
 */
export function rehearsalOptions(status: SwitchingStatus, rehearsals: Rehearsal[]): RehearsalOption[] {
    const options: RehearsalOption[] = [{ label: 'Production', value: '' }];
    const offered = status.rehearsal.selectable ? rehearsals : [];
    for (const rehearsal of offered) {
        options.push({ label: rehearsal.name, value: rehearsal.name, title: rehearsal.description || undefined });
    }

    const current = status.currentRehearsal;
    if (current !== null && !options.some(_ => _.value.toLowerCase() === current.toLowerCase())) {
        options.push({ label: current, value: current });
    }

    return options;
}
