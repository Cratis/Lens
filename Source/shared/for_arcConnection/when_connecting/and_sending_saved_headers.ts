import { afterEach, describe, it } from 'vitest';
import { aTenant, aUser, settingsWith, uninstallChromeStub } from '../../../testing/chromeStub';
import { connectToArc } from '../../arcConnection';
import { aHost, aSnapshot, PAGE_ORIGIN, restoreFetch } from '../given/a_host';

const additionalHeaders = {
    'x-saved': 'saved value',
    'x-from-arc': 'configured value',
};

async function connect(baseUrl: string, pageOrigin: string | null) {
    const host = aHost({});
    await connectToArc({ ...aSnapshot(baseUrl), pageOrigin }, settingsWith({
        arcBaseUrl: baseUrl,
        arcPageOrigin: new URL(baseUrl).origin,
        users: [aUser()],
        tenants: [aTenant()],
        activeUserId: 'user-1',
        activeTenantId: 'tenant-1',
        headers: [
            { name: 'x-saved', value: additionalHeaders['x-saved'], description: '', source: 'custom' },
            { name: 'x-from-arc', value: additionalHeaders['x-from-arc'], description: '', source: 'arc' },
        ],
    }));
    return host.requests.find(_ => _.url === `${baseUrl}/.cratis/me`)!;
}

afterEach(() => {
    restoreFetch();
    uninstallChromeStub();
});

describe('when reaching Arc on the page origin', () => {
    it.each([PAGE_ORIGIN, `${PAGE_ORIGIN}:443/api`])('should send the additional headers to %s without following redirects', async baseUrl => {
        const request = await connect(baseUrl, PAGE_ORIGIN);
        request.headers.should.include(additionalHeaders);
        request.redirect.should.equal('error');
    });
});

describe('when reaching Arc without a matching page origin', () => {
    it.each([
        [`${PAGE_ORIGIN}:8080`, PAGE_ORIGIN],
        ['http://app.example.com', PAGE_ORIGIN],
        ['https://app.example.com.other.test', PAGE_ORIGIN],
        [PAGE_ORIGIN, null],
    ])('should send only the Lens context, not saved additional headers, to %s from %s', async (baseUrl, pageOrigin) => {
        const request = await connect(baseUrl, pageOrigin);
        request.headers.should.include({ 'X-MS-CLIENT-PRINCIPAL-ID': 'user-1', 'x-cratis-tenant-id': 'tenant-1' });
        Object.keys(request.headers).filter(_ => _ in additionalHeaders).should.be.empty;
        request.redirect.should.equal('follow');
    });
});
