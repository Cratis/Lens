import { afterEach, beforeEach, describe, it } from 'vitest';
import { NO_OVERRIDES, withAudienceSwitch, withPathSwitch } from '../../../arc/availability';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { AppliedOverrides, applyOverrides, connectToArc } from '../../arcConnection';
import { ExtensionSettings } from '../../types';
import { aHost, aSnapshot, Host, lastRequest, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

const MANIFEST = { manifestVersion: '69cd5d8b63aa83f5', entries: ['audience:Plus', 'audience:Preview', 'part:Fleet', 'part:Fleet/Billing'] };

describe('when applying overrides with permission to narrow and the page is behind AuthProxy', () => {
    let host: Host;
    let settings: ExtensionSettings;
    let applied: AppliedOverrides;

    beforeEach(async () => {
        host = aHost({
            [`GET ${PAGE_ORIGIN}/.cratis/switching`]: { status: 200, body: { proxy: true, tenant: 'fixed', rehearsal: 'disabled-by-operator', user: 'fixed', currentRehearsal: null } },
            [`GET ${PAGE_ORIGIN}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'fixed', rehearsal: 'not-allowed', user: 'fixed', overrides: 'narrow' } } },
            [`POST ${PAGE_ORIGIN}/.cratis/availability-overrides`]: { status: 200, body: { overrides: 'v1.69cd5d8b63aa83f5.gA', overridePermission: 'narrow' } },
        });
        settings = settingsWith({ arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(), settings);
        applied = await applyOverrides(connection!, settings, withPathSwitch(withAudienceSwitch(NO_OVERRIDES, 'Plus', 'on'), 'Fleet/Billing', 'off'), MANIFEST);
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should post only what switches off, as the v1 bitset, from the page', () => lastRequest(host).should.deep.include({
        url: `${PAGE_ORIGIN}/.cratis/availability-overrides`,
        method: 'POST',
        body: { overrides: 'v1.69cd5d8b63aa83f5.gA' },
    }));
    it('should show only what is in force', () => applied.overrides.should.deep.equal({ ...NO_OVERRIDES, disabledPaths: ['Fleet/Billing'] }));
    it('should leave the settings alone', () => applied.settings.should.equal(settings));
});

describe('when clearing overrides and the page is behind AuthProxy', () => {
    let host: Host;

    beforeEach(async () => {
        host = aHost({
            [`GET ${PAGE_ORIGIN}/.cratis/switching`]: { status: 200, body: { proxy: true, rehearsal: 'selectable', currentRehearsal: null } },
            [`GET ${PAGE_ORIGIN}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'fixed', rehearsal: 'fixed', user: 'fixed', overrides: 'widen' } } },
            [`POST ${PAGE_ORIGIN}/.cratis/availability-overrides`]: { status: 200, body: { overrides: null } },
        });
        const settings = settingsWith({ arcPageOrigin: PAGE_ORIGIN });
        const connection = await connectToArc(aSnapshot(), settings);
        await applyOverrides(connection!, settings, NO_OVERRIDES, MANIFEST);
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should post null', () => (lastRequest(host).body as { overrides: unknown }).should.deep.equal({ overrides: null }));
});
