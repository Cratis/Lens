import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { buildContextRequestOptions } from '../../requestHeaders';
import { ExtensionSettings } from '../../types';
import { connectToArc, switchRehearsal } from '../../arcConnection';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

const ARC = 'http://localhost:5000';

describe('when switching rehearsal and the host is reached directly', () => {
    let host: Host;
    let result: ExtensionSettings;
    let requestsBefore: number;

    beforeEach(async () => {
        host = aHost({
            [`GET ${ARC}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'selectable', rehearsal: 'selectable', user: 'selectable', overrides: 'widen' } } },
            [`GET ${ARC}/.cratis/rehearsals`]: { status: 200, body: [{ name: 'Staging' }] },
        });
        const settings = settingsWith({ arcBaseUrl: ARC, arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(ARC), settings);
        requestsBefore = host.requests.length;
        result = await switchRehearsal(connection!, settings, 'Staging');
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should keep the rehearsal for the page origin', () => result.directSelections.should.deep.equal({ [PAGE_ORIGIN]: { rehearsal: 'Staging', availabilityOverrides: '' } }));
    it('should send it as the rehearsal header from then on', () => buildContextRequestOptions(result, ARC, PAGE_ORIGIN).headers['x-cratis-rehearsal'].should.equal('Staging'));
    it('should not ask the host for anything', () => host.requests.length.should.equal(requestsBefore));
    it('should leave the reload to the service worker, once the rules are in place', () => host.chrome.reloadedTabs.should.deep.equal([]));
});

describe('when switching back to production and the host is reached directly', () => {
    let result: ExtensionSettings;

    beforeEach(async () => {
        aHost({});
        const settings = settingsWith({
            arcBaseUrl: ARC,
            arcPageOrigin: PAGE_ORIGIN,
            directSelections: { [PAGE_ORIGIN]: { rehearsal: 'Staging', availabilityOverrides: '' } },
        });
        const connection = await connectToArc(aSnapshot(ARC), settings);
        result = await switchRehearsal(connection!, settings, null);
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should forget the selection', () => result.directSelections.should.deep.equal({}));
    it('should no longer send the rehearsal header', () => ('x-cratis-rehearsal' in buildContextRequestOptions(result, ARC, PAGE_ORIGIN).headers).should.be.false);
});
