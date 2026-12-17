import { describe, it } from 'vitest';
import { aTenant, aUser, settingsWith } from '../../testing/chromeStub';
import { buildAdditionalHeaders, buildContextRequestOptions } from '../requestHeaders';

const PAGE_ORIGIN = 'https://app.test';

const base = {
    users: [aUser({ id: 'u-1', name: 'Ada', claims: [{ type: 'org_id', value: 'org-7' }] })],
    tenants: [aTenant({ id: 'acme' })],
    activeUserId: 'u-1',
    activeTenantId: 'acme',
};

describe('when building the additional headers', () => {
    const headers = buildAdditionalHeaders(settingsWith({
        ...base,
        headers: [
            { name: 'x-client-id', value: '{user.id}', defaultValue: '{user.id}', description: '', source: 'arc' },
            { name: 'x-org-id', value: '{user.claims.org_id}', description: '', source: 'custom' },
            { name: 'x-missing', value: '{user.claims.nope}', description: '', source: 'custom' },
            { name: '  ', value: 'blank name', description: '', source: 'custom' },
        ],
    }));

    it('should fill each value for the active user', () => {
        headers['x-client-id'].should.equal('u-1');
        headers['x-org-id'].should.equal('org-7');
    });

    it('should leave out a header that cannot be filled', () => {
        Object.keys(headers).should.not.include('x-missing');
    });

    it('should leave out a header without a name', () => {
        Object.keys(headers).should.have.length(2);
    });
});

describe('when the backend supplies the identity headers', () => {
    const settings = settingsWith({
        ...base,
        replaceIdentityHeaders: true,
        headers: [{ name: 'authorization', value: 'Bearer dev-{user.id}', description: '', source: 'arc' }],
    });
    const headers = buildContextRequestOptions(settings, PAGE_ORIGIN, PAGE_ORIGIN).headers;

    it('should not send the Microsoft identity headers', () => {
        Object.keys(headers).filter(_ => _.startsWith('X-MS-CLIENT-PRINCIPAL')).should.have.length(0);
    });

    it('should send the backend\'s headers and the tenant header', () => {
        headers['authorization'].should.equal('Bearer dev-u-1');
        headers['x-cratis-tenant-id'].should.equal('acme');
    });
});

describe('when the backend does not supply identity headers', () => {
    const headers = buildContextRequestOptions(settingsWith(base), PAGE_ORIGIN, PAGE_ORIGIN).headers;

    it('should send the Microsoft identity headers', () => {
        headers['X-MS-CLIENT-PRINCIPAL-ID'].should.equal('u-1');
    });
});

describe('when the backend does not select the tenant by a header', () => {
    const headers = buildContextRequestOptions(settingsWith({ ...base, tenantHeaderName: '' }), PAGE_ORIGIN, PAGE_ORIGIN).headers;

    it('should not send a tenant header', () => {
        Object.keys(headers).should.not.include('x-cratis-tenant-id');
    });
});
