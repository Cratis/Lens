import { describe, it } from 'vitest';
import { SwitchingStatus } from '../../arc/switching';
import { rehearsalOptions } from '../rehearsalOptions';

function status(overrides: Partial<SwitchingStatus> = {}): SwitchingStatus {
    return {
        behindProxy: false,
        currentRehearsal: null,
        tenant: { selectable: true },
        rehearsal: { selectable: true },
        user: { selectable: true },
        overrides: 'widen',
        ...overrides,
    };
}

const declared = [{ name: 'Staging', description: 'Partners\' test systems', grants: [], suspends: [] }, { name: 'Demo', description: '', grants: [], suspends: [] }];

describe('when switching is open', () => {
    it('should offer production and every declared rehearsal', () => rehearsalOptions(status(), declared).map(_ => _.value).should.deep.equal(['', 'Staging', 'Demo']));
});

describe('when switching is closed', () => {
    it('should offer only production', () => rehearsalOptions(status({ rehearsal: { selectable: false } }), declared).map(_ => _.value).should.deep.equal(['']));
});

describe('when switching is closed while the page is in a rehearsal', () => {
    const options = rehearsalOptions(status({ rehearsal: { selectable: false }, currentRehearsal: 'Staging' }), []);

    it('should still offer leaving it for production', () => options.map(_ => _.value).should.deep.equal(['', 'Staging']));
});
