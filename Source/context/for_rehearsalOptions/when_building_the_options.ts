import { describe, it } from 'vitest';
import { Rehearsal } from '../../arc/rehearsals';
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

function rehearsal(name: string, access: Rehearsal['access'] = 'selectable'): Rehearsal {
    return { name, description: '', grants: [], suspends: [], access };
}

const declared = [{ ...rehearsal('Staging'), description: 'Partners\' test systems' }, rehearsal('Demo')];

describe('when switching is open', () => {
    const options = rehearsalOptions(status(), declared);

    it('should offer production and every declared rehearsal', () => options.map(_ => _.value).should.deep.equal(['', 'Staging', 'Demo']));
    it('should let every one be selected', () => options.every(_ => !_.disabled).should.be.true);
});

describe('when switching is closed', () => {
    const options = rehearsalOptions(status({ rehearsal: { selectable: false, reason: 'Rehearsal selection is closed for this environment' } }), declared);

    it('should still list the declared rehearsals', () => options.map(_ => _.value).should.deep.equal(['', 'Staging', 'Demo']));
    it('should let only production be selected', () => options.map(_ => _.disabled).should.deep.equal([false, true, true]));
    it('should give the lock as the reason', () => options[1].reason!.should.equal('Rehearsal selection is closed for this environment'));
});

describe('when the caller may not select some rehearsals', () => {
    const options = rehearsalOptions(status(), [rehearsal('Staging'), rehearsal('Partners', 'not-available'), rehearsal('Pilot', 'forbidden')]);

    it('should let only the selectable ones be selected', () => options.map(_ => _.disabled).should.deep.equal([false, false, true, true]));
    it('should send the user to the operator for one not available to them', () => options[2].reason!.should.equal('Not available to you - ask the operator'));
    it('should send the user to the application owner for one not permitted', () => options[3].reason!.should.equal('Not permitted - ask the application owner'));
});

describe('when switching is closed while the page is in a rehearsal', () => {
    const options = rehearsalOptions(status({ rehearsal: { selectable: false }, currentRehearsal: 'Staging' }), []);

    it('should still offer leaving it for production', () => options.map(_ => _.value).should.deep.equal(['', 'Staging']));
});
