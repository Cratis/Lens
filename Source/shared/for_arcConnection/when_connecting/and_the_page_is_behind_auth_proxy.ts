import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { ArcConnection, connectToArc } from '../../arcConnection';
import { PROXY_REHEARSALS_KEY } from '../../watermarks';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, restoreFetch, TAB_ID } from '../given/a_host';

describe('when connecting and the page is behind AuthProxy', () => {
    let host: Host;
    let connection: ArcConnection | null;

    beforeEach(async () => {
        host = aHost({
            [`GET ${PAGE_ORIGIN}/.cratis/switching`]: { status: 200, body: { proxy: true, tenant: 'selectable', rehearsal: 'selectable', user: 'fixed', currentRehearsal: 'Staging' } },
            [`GET ${PAGE_ORIGIN}/.cratis/me`]: { status: 200, body: { rehearsal: 'Staging', switching: { tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', overrides: 'narrow' } } },
            [`GET ${PAGE_ORIGIN}/.cratis/rehearsals`]: { status: 200, body: [{ name: 'Staging' }, { name: 'Demo' }] },
        });
        connection = await connectToArc(aSnapshot('https://api.example.com'), settingsWith());
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should talk to the host from inside the page', () => connection!.transport.behindProxy.should.be.true);
    it('should make every request in the page the developer is on', () => host.chrome.scriptedTabs.every(_ => _ === TAB_ID).should.be.true);
    it('should send every request to the page origin, where AuthProxy is', () => host.requests.every(_ => _.url.startsWith(PAGE_ORIGIN)).should.be.true);
    it('should never switch the user', () => connection!.status.user.selectable.should.be.false);
    it('should know the current rehearsal', () => connection!.status.currentRehearsal!.should.equal('Staging'));
    it('should list the declared rehearsals', () => connection!.rehearsals.map(_ => _.name).should.deep.equal(['Staging', 'Demo']));
    it('should remember the rehearsal for the watermark', () => host.chrome.localStore[PROXY_REHEARSALS_KEY]!.should.deep.equal({ [PAGE_ORIGIN]: 'Staging' }));
});
