import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { ArcConnection, connectToArc } from '../../arcConnection';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

const ARC = 'https://api.example.com';

describe('when connecting and the application refuses the rehearsal sent directly', () => {
    let host: Host;
    let connection: ArcConnection | null;

    beforeEach(async () => {
        // The application refuses every request in a rehearsal the caller may not run in.
        host = aHost({
            [`GET ${ARC}/.cratis/me`]: request => request.headers['x-cratis-rehearsal']
                ? { status: 403, body: { refusal: 'not-available' } }
                : { status: 200, body: { rehearsal: null, switching: { tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', overrides: 'none' } } },
            [`GET ${ARC}/.cratis/rehearsals`]: request => request.headers['x-cratis-rehearsal']
                ? { status: 403, body: { refusal: 'not-available' } }
                : { status: 200, body: [{ name: 'Staging', access: 'not-available' }, { name: 'Demo', access: 'selectable' }] },
        });
        connection = await connectToArc(aSnapshot(ARC), settingsWith({
            arcPageOrigin: PAGE_ORIGIN,
            directSelections: { [PAGE_ORIGIN]: { rehearsal: 'Staging', availabilityOverrides: '' } },
        }));
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should keep the refusal to show', () => connection!.status.rehearsalRefusal!.should.equal('not-available'));
    it('should still be in the rehearsal, so it can be left', () => connection!.status.currentRehearsal!.should.equal('Staging'));
    it('should ask what the caller may do in production', () => connection!.status.rehearsal.selectable.should.be.true);
    it('should list the rehearsals from production', () => connection!.rehearsals.map(_ => _.access).should.deep.equal(['not-available', 'selectable']));
    it('should talk to the application without the refused rehearsal', () => host.requests[host.requests.length - 1].headers.should.not.have.property('x-cratis-rehearsal'));
});
