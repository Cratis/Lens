import { afterEach, beforeEach, describe, it } from 'vitest';
import { settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { ArcConnection, connectToArc } from '../../arcConnection';
import { aHost, aSnapshot, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

describe('when connecting and rehearsal selection is closed for the environment', () => {
    let connection: ArcConnection | null;

    beforeEach(async () => {
        aHost({
            [`GET ${PAGE_ORIGIN}/.cratis/switching`]: { status: 200, body: { proxy: true, tenant: 'fixed', rehearsal: 'disabled-by-operator', user: 'fixed', currentRehearsal: null } },
            [`GET ${PAGE_ORIGIN}/.cratis/me`]: { status: 200, body: { rehearsal: null, switching: { tenant: 'fixed', rehearsal: 'selectable', user: 'fixed', overrides: 'none' } } },
            [`GET ${PAGE_ORIGIN}/.cratis/rehearsals`]: { status: 200, body: [{ name: 'Staging', access: 'selectable' }] },
        });
        connection = await connectToArc(aSnapshot(), settingsWith());
    });

    afterEach(() => {
        restoreFetch();
        uninstallChromeStub();
    });

    it('should not let the rehearsal be switched', () => connection!.status.rehearsal.selectable.should.be.false);
    it('should still list the declared rehearsals, to show why they cannot be selected', () => connection!.rehearsals.map(_ => _.name).should.deep.equal(['Staging']));
});
