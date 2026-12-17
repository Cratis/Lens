import { afterEach, beforeEach, describe, it } from 'vitest';
import { NO_OVERRIDES, withAudienceSwitch, withPathSwitch } from '../../../arc/availability';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { AppliedOverrides, applyOverrides, connectToArc } from '../../arcConnection';
import { buildContextRequestOptions } from '../../requestHeaders';
import { aHost, aSnapshot, Host, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

const ARC = 'http://localhost:5000';
const MANIFEST = { manifestVersion: '69cd5d8b63aa83f5', entries: ['audience:Plus', 'audience:Preview', 'part:Fleet', 'part:Fleet/Billing'] };

describe('when applying overrides on a Development host reached directly', () => {
    let host: Host;
    let applied: AppliedOverrides;
    let requestsBefore: number;

    beforeEach(async () => {
        host = aHost({
            [`GET ${ARC}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'selectable', rehearsal: 'fixed', user: 'selectable', overrides: 'widen' } } },
        });
        const settings = settingsWith({ arcBaseUrl: ARC, arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(ARC), settings);
        requestsBefore = host.requests.length;
        applied = await applyOverrides(connection!, settings, withPathSwitch(withAudienceSwitch(NO_OVERRIDES, 'Plus', 'on'), 'Fleet/Billing', 'off'), MANIFEST);
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should keep the v1 bitset for this browser only', () => applied.settings.directSelections[PAGE_ORIGIN].availabilityOverrides.should.equal('v1.69cd5d8b63aa83f5.gQ'));
    it('should send it as the overrides header from then on', () => buildContextRequestOptions(applied.settings, ARC, PAGE_ORIGIN).headers['x-cratis-availability-overrides'].should.equal('v1.69cd5d8b63aa83f5.gQ'));
    it('should not change anything on the host', () => host.requests.length.should.equal(requestsBefore));
});
