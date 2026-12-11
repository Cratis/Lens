import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { ArcConnection, connectToArc } from '../../arcConnection';
import { PROXY_REHEARSALS_KEY } from '../../watermarks';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

const ARC = 'http://localhost:5000';

describe('when connecting and the host is reached directly', () => {
    let host: Host;
    let connection: ArcConnection | null;

    beforeEach(async () => {
        // Nothing answers /.cratis/switching but the application's own fallback page.
        host = aHost({
            [`GET ${ARC}/.cratis/me`]: { status: 200, body: { rehearsal: 'Staging', switching: { tenant: 'selectable', rehearsal: 'selectable', user: 'selectable', overrides: 'widen' } } },
            [`GET ${ARC}/.cratis/rehearsals`]: { status: 200, body: [{ name: 'Staging' }] },
        });
        host.chrome.localStore[PROXY_REHEARSALS_KEY] = { [PAGE_ORIGIN]: 'Staging' };
        connection = await connectToArc(aSnapshot(ARC), settingsWith({
            arcPageOrigin: PAGE_ORIGIN,
            directSelections: { [PAGE_ORIGIN]: { rehearsal: 'Staging', availabilityOverrides: '' } },
        }));
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should talk to the Arc host from Lens', () => connection!.transport.behindProxy.should.be.false);
    it('should send the selected rehearsal itself', () => host.requests.find(_ => _.url === `${ARC}/.cratis/me`)!.headers['x-cratis-rehearsal'].should.equal('Staging'));
    it('should let the user be switched', () => connection!.status.user.selectable.should.be.true);
    it('should know the current rehearsal', () => connection!.status.currentRehearsal!.should.equal('Staging'));
    it('should forget that the page was behind AuthProxy', () => host.chrome.localStore[PROXY_REHEARSALS_KEY]!.should.deep.equal({}));
});
