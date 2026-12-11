import { describe, it } from 'vitest';
import { ArcSwitching, ProxySwitching, resolveSwitching } from '../switching';

function proxy(overrides: Partial<ProxySwitching> = {}): ProxySwitching {
    return { tenant: 'selectable', rehearsal: 'selectable', user: 'fixed', currentRehearsal: null, ...overrides };
}

function arc(overrides: Partial<ArcSwitching> = {}): ArcSwitching {
    return { rehearsal: null, tenant: 'selectable', rehearsalSwitching: 'selectable', user: 'selectable', overrides: 'widen', ...overrides };
}

describe('when behind AuthProxy with both locks open', () => {
    const status = resolveSwitching(proxy({ currentRehearsal: 'Staging' }), arc({ user: 'fixed', overrides: 'narrow' }));

    it('should know it is behind AuthProxy', () => status.behindProxy.should.be.true);
    it('should take the current rehearsal from AuthProxy', () => status.currentRehearsal!.should.equal('Staging'));
    it('should let the rehearsal be switched', () => status.rehearsal.selectable.should.be.true);
    it('should never let the user be switched', () => status.user.selectable.should.be.false);
    it('should explain why the user is fixed', () => status.user.reason!.should.contain('AuthProxy'));
    it('should take the override permission from the application', () => status.overrides.should.equal('narrow'));
});

describe('when behind AuthProxy and the operator has not enabled rehearsal selection', () => {
    const status = resolveSwitching(proxy({ rehearsal: 'disabled-by-operator' }), arc());

    it('should not let the rehearsal be switched', () => status.rehearsal.selectable.should.be.false);
    it('should name the operator lock', () => status.rehearsal.reason!.should.contain('Rehearsals:Selection:Enabled'));
});

describe('when behind AuthProxy and the application does not allow the caller to switch rehearsals', () => {
    const status = resolveSwitching(proxy(), arc({ rehearsalSwitching: 'not-allowed' }));

    it('should not let the rehearsal be switched', () => status.rehearsal.selectable.should.be.false);
    it('should name the application lock', () => status.rehearsal.reason!.should.contain('AllowRehearsalSwitching'));
});

describe('when reaching a Development host directly', () => {
    const status = resolveSwitching(null, arc({ rehearsal: 'Staging' }));

    it('should not be behind AuthProxy', () => status.behindProxy.should.be.false);
    it('should take the current rehearsal from the application', () => status.currentRehearsal!.should.equal('Staging'));
    it('should let the user be switched', () => status.user.selectable.should.be.true);
    it('should let the tenant be switched', () => status.tenant.selectable.should.be.true);
    it('should let the rehearsal be switched', () => status.rehearsal.selectable.should.be.true);
});

describe('when reaching a production host directly', () => {
    const status = resolveSwitching(null, arc({ user: 'fixed', tenant: 'fixed', rehearsalSwitching: 'fixed', overrides: 'none' }));

    it('should not let the user be switched', () => status.user.selectable.should.be.false);
    it('should explain that production fixes the user', () => status.user.reason!.should.contain('production'));
    it('should not let the tenant be switched', () => status.tenant.selectable.should.be.false);
    it('should explain that the application declares no rehearsals', () => status.rehearsal.reason!.should.contain('declares no rehearsals'));
    it('should explain why overrides are not permitted', () => status.overridesReason!.should.contain('not permitted'));
});

describe('when the application predates rehearsals', () => {
    const status = resolveSwitching(null, null);

    it('should keep letting the user be switched, as Lens always has', () => status.user.selectable.should.be.true);
    it('should keep letting the tenant be switched', () => status.tenant.selectable.should.be.true);
    it('should not offer rehearsals', () => status.rehearsal.selectable.should.be.false);
    it('should permit no overrides', () => status.overrides.should.equal('none'));
    it('should run in production', () => (status.currentRehearsal === null).should.be.true);
});
