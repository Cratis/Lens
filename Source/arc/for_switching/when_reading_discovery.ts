import { describe, it } from 'vitest';
import { parseArcSwitching, parseProxySwitching } from '../switching';

describe('when AuthProxy answers the switching discovery', () => {
    const switching = parseProxySwitching({
        status: 200,
        body: { proxy: true, tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', currentRehearsal: 'Staging' },
    });

    it('should read what can be switched', () => switching!.should.deep.equal({ tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', currentRehearsal: 'Staging' }));
});

describe('when something other than AuthProxy answers the switching discovery', () => {
    it('should not take a page the host falls back to as AuthProxy', () => (parseProxySwitching({ status: 200, body: undefined }) === null).should.be.true);
    it('should not take a missing route as AuthProxy', () => (parseProxySwitching({ status: 404, body: { proxy: true } }) === null).should.be.true);
    it('should not take an answer without the proxy marker as AuthProxy', () => (parseProxySwitching({ status: 200, body: { rehearsal: 'selectable' } }) === null).should.be.true);
});

describe('when AuthProxy reports a current rehearsal that is not a rehearsal name', () => {
    const switching = parseProxySwitching({ status: 200, body: { proxy: true, currentRehearsal: 'Production' } });

    it('should read it as production', () => (switching!.currentRehearsal === null).should.be.true);
});

describe('when Arc reports switching for the caller', () => {
    const switching = parseArcSwitching({
        status: 200,
        body: { id: 'ada', rehearsal: 'Staging', switching: { tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', overrides: 'narrow' } },
    });

    it('should read it', () => switching!.should.deep.equal({ rehearsal: 'Staging', tenant: 'fixed', rehearsalSwitching: 'selectable', user: 'fixed', overrides: 'narrow' }));
});

describe('when Arc reports no switching', () => {
    it('should read as an Arc that predates rehearsals', () => (parseArcSwitching({ status: 200, body: { id: 'ada' } }) === null).should.be.true);
});
