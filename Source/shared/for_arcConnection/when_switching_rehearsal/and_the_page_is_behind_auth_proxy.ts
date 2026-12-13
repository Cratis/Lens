import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { ExtensionSettings } from '../../types';
import { connectToArc, switchRehearsal } from '../../arcConnection';
import { PROXY_REHEARSALS_KEY } from '../../watermarks';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, lastRequest, restoreFetch, TAB_ID } from '../given/a_host';

const PROXY_ROUTES = {
    [`GET ${PAGE_ORIGIN}/.cratis/switching`]: { status: 200, body: { proxy: true, tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', currentRehearsal: null } },
    [`GET ${PAGE_ORIGIN}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', overrides: 'none' } } },
    [`GET ${PAGE_ORIGIN}/.cratis/rehearsals`]: { status: 200, body: [{ name: 'Staging' }] },
};

describe('when switching rehearsal and the page is behind AuthProxy', () => {
    let host: Host;
    let settings: ExtensionSettings;
    let result: ExtensionSettings;

    beforeEach(async () => {
        host = aHost({
            ...PROXY_ROUTES,
            [`POST ${PAGE_ORIGIN}/.cratis/select-rehearsal`]: { status: 200, body: { rehearsal: 'Staging', overridePermission: 'none' } },
        });
        settings = settingsWith({ arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(), settings);
        result = await switchRehearsal(connection!, settings, 'staging');
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should ask AuthProxy to select it, from the page', () => lastRequest(host).should.deep.include({
        url: `${PAGE_ORIGIN}/.cratis/select-rehearsal`,
        method: 'POST',
        body: { rehearsal: 'staging' },
    }));
    it('should not send it as a header', () => Object.keys(lastRequest(host).headers).should.deep.equal(['Content-Type']));
    it('should leave the settings alone', () => result.should.equal(settings));
    it('should show the watermark with the name AuthProxy answered with', () => host.chrome.localStore[PROXY_REHEARSALS_KEY]!.should.deep.equal({ [PAGE_ORIGIN]: 'Staging' }));
    it('should reload the page into it', () => host.chrome.reloadedTabs.should.deep.equal([TAB_ID]));
});

describe('when switching rehearsal and AuthProxy passes the application\'s refusal through', () => {
    let host: Host;
    let error: unknown;

    beforeEach(async () => {
        host = aHost({
            ...PROXY_ROUTES,
            [`POST ${PAGE_ORIGIN}/.cratis/select-rehearsal`]: { status: 403, body: { refusal: 'forbidden', error: 'forbidden' } },
        });
        const settings = settingsWith({ arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(), settings);
        try {
            await switchRehearsal(connection!, settings, 'Staging');
        } catch (switchError) {
            error = switchError;
        }
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should send the user to the application owner', () => (error as Error).message.should.equal('Could not select the rehearsal Staging: Not permitted - ask the application owner'));
    it('should not show a watermark', () => host.chrome.localStore[PROXY_REHEARSALS_KEY]!.should.deep.equal({ [PAGE_ORIGIN]: null }));
    it('should not reload the page', () => host.chrome.reloadedTabs.should.deep.equal([]));
});
