import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { connectToArc, switchRehearsal } from '../../arcConnection';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

describe('when switching rehearsal and the caller may not select it', () => {
    let host: Host;
    let error: unknown;

    beforeEach(async () => {
        host = aHost({
            [`GET ${PAGE_ORIGIN}/.cratis/switching`]: { status: 200, body: { proxy: true, tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', currentRehearsal: null } },
            [`GET ${PAGE_ORIGIN}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', overrides: 'none' } } },
            [`GET ${PAGE_ORIGIN}/.cratis/rehearsals`]: { status: 200, body: [{ name: 'Staging', access: 'not-available' }] },
            [`POST ${PAGE_ORIGIN}/.cratis/select-rehearsal`]: { status: 200, body: { rehearsal: 'Staging' } },
        });
        const settings = settingsWith({ arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(), settings);
        try {
            await switchRehearsal(connection!, settings, 'staging');
        } catch (switchError) {
            error = switchError;
        }
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should send the user to the operator', () => (error as Error).message.should.equal('Could not select the rehearsal Staging: Not available to you - ask the operator'));
    it('should not ask AuthProxy to select it', () => host.requests.some(_ => _.url.endsWith('/.cratis/select-rehearsal')).should.be.false);
    it('should not reload the page', () => host.chrome.reloadedTabs.should.deep.equal([]));
});
