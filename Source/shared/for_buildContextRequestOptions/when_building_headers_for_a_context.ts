import { beforeEach, describe, it } from 'vitest';
import { aTenant, aUser, settingsWith } from '../../testing/chromeStub';
import { buildContextRequestOptions } from '../requestHeaders';

describe('when a user and tenant are active', () => {
    let headers: Record<string, string>;

    beforeEach(() => {
        headers = buildContextRequestOptions(settingsWith({
            users: [aUser()],
            tenants: [aTenant()],
            activeUserId: 'user-1',
            activeTenantId: 'tenant-1',
        }), 'https://api.test', 'https://app.test').headers;
    });

    it('should carry the identity and the tenancy', () => {
        headers['X-MS-CLIENT-PRINCIPAL-ID'].should.equal('user-1');
        headers['x-cratis-tenant-id'].should.equal('tenant-1');
    });

    it('should encode application properties into the principal', () => {
        const principal = JSON.parse(atob(headers['X-MS-CLIENT-PRINCIPAL']));
        principal.identityProvider.should.equal('aad');
        principal.claims.should.deep.equal([{ typ: 'role', val: 'admin' }]);
    });
});

describe('when a user carries no roles', () => {
    let principal: { userRoles: string[] };

    beforeEach(() => {
        const headers = buildContextRequestOptions(settingsWith({
            users: [aUser({ roles: [] })],
            activeUserId: 'user-1',
        }), 'https://api.test', null).headers;
        principal = JSON.parse(atob(headers['X-MS-CLIENT-PRINCIPAL']));
    });

    it('should fall back to the anonymous role set', () => {
        principal.userRoles.should.deep.equal(['authenticated', 'anonymous']);
    });
});

describe('when sending an explorer request with saved headers', () => {
    const settings = settingsWith({ headers: [{ name: 'x-saved', value: 'saved value', description: '', source: 'custom' }] });

    it.each([
        { method: 'POST', endpoint: 'https://app.test/api/command' },
        { method: 'GET', endpoint: 'https://app.test:443/api/query' },
    ])('should attach the saved header and reject redirects for $method $endpoint', ({ method, endpoint }) => {
        const request = new Request(endpoint, { method, ...buildContextRequestOptions(settings, endpoint, 'https://app.test') });

        request.headers.get('x-saved')!.should.equal('saved value');
        request.redirect.should.equal('error');
    });

    it.each([
        { method: 'POST', endpoint: 'https://app.test:8443/api/command', pageOrigin: 'https://app.test' },
        { method: 'GET', endpoint: 'https://api.test/api/query', pageOrigin: 'https://app.test' },
        { method: 'GET', endpoint: 'https://app.test/api/query', pageOrigin: null },
        { method: 'GET', endpoint: 'data:text/plain,opaque', pageOrigin: 'null' },
    ])('should omit the saved header and allow redirects for $endpoint from $pageOrigin', ({ method, endpoint, pageOrigin }) => {
        const request = new Request(endpoint, { method, ...buildContextRequestOptions(settings, endpoint, pageOrigin) });

        request.headers.has('x-saved').should.be.false;
        request.redirect.should.equal('follow');
    });

    it.each([
        { name: 'x-user', value: '{user.id}' },
        { name: 'x-cratis-rehearsal', value: 'saved value' },
    ])('should allow redirects when the saved $name header is not sent to the page origin', ({ name, value }) => {
        const pageOrigin = 'https://app.test';
        const endpoint = `${pageOrigin}/api/query`;
        const settings = settingsWith({
            arcPageOrigin: pageOrigin,
            directSelections: { [pageOrigin]: { rehearsal: 'Staging', availabilityOverrides: '' } },
            headers: [{ name, value, description: '', source: 'custom' }],
        });
        const request = new Request(endpoint, buildContextRequestOptions(settings, endpoint, pageOrigin));

        Array.from(request.headers.entries()).should.deep.equal([['x-cratis-rehearsal', 'Staging']]);
        request.redirect.should.equal('follow');
    });
});

describe('when there are no settings at all', () => {
    it('should produce no headers', () => {
        Object.keys(buildContextRequestOptions(null, 'https://api.test', null).headers).should.have.lengthOf(0);
    });
});

describe('when nothing is selected', () => {
    it('should produce no headers', () => {
        Object.keys(buildContextRequestOptions(settingsWith(), 'https://api.test', null).headers).should.have.lengthOf(0);
    });
});
