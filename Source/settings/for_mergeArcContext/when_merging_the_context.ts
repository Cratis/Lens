import { describe, it } from 'vitest';
import { settingsWith } from '../../testing/chromeStub';
import { buildAdditionalHeaders } from '../../shared/requestHeaders';
import { ArcDevelopmentSources, mergeArcSourcedSettings } from '../arcDevelopmentSources';

function sources(overrides: Partial<ArcDevelopmentSources>): ArcDevelopmentSources {
    return { users: [], tenants: [], usersFailed: false, tenantsFailed: false, contextFailed: false, ...overrides };
}

const context = {
    tenantHeader: 'x-tenant',
    replaceIdentityHeaders: true,
    headers: [{ name: 'x-client-id', value: '{user.id}', description: 'The Keto subject' }],
};

describe('when the backend describes its context', () => {
    const merged = mergeArcSourcedSettings(settingsWith({ headers: [{ name: 'mine', value: 'x', description: '', source: 'custom' }] }), sources({ context }));

    it('should take the tenant header', () => {
        merged.tenantHeaderName.should.equal('x-tenant');
    });

    it('should take the identity header choice', () => {
        merged.replaceIdentityHeaders.should.equal(true);
    });

    it('should add the backend headers with their default', () => {
        const header = merged.headers.find(_ => _.name === 'x-client-id')!;
        header.value.should.equal('{user.id}');
        header.defaultValue!.should.equal('{user.id}');
        header.source!.should.equal('arc');
    });

    it('should keep the developer\'s own headers', () => {
        merged.headers.map(_ => _.name).should.include('mine');
    });
});

describe('when the developer overrode a backend header and the backend is read again', () => {
    const before = settingsWith({
        headers: [{ name: 'X-Client-Id', value: 'dev-{user.id}', defaultValue: '{user.id}', description: '', source: 'arc' }],
    });
    const merged = mergeArcSourcedSettings(before, sources({ context }));

    it('should keep the override', () => {
        merged.headers.find(_ => _.name === 'x-client-id')!.value.should.equal('dev-{user.id}');
    });

    it('should take the backend\'s new default', () => {
        merged.headers.find(_ => _.name === 'x-client-id')!.defaultValue!.should.equal('{user.id}');
    });
});

describe('when the backend changed the default of a header that was not overridden', () => {
    const before = settingsWith({
        headers: [{ name: 'x-client-id', value: 'old', defaultValue: 'old', description: '', source: 'arc' }],
    });
    const merged = mergeArcSourcedSettings(before, sources({ context }));

    it('should follow the backend', () => {
        merged.headers.find(_ => _.name === 'x-client-id')!.value.should.equal('{user.id}');
    });
});

describe('when the backend says the tenant is not selected by a header', () => {
    const merged = mergeArcSourcedSettings(settingsWith(), sources({ context: { ...context, tenantHeader: null } }));

    it('should send no tenant header', () => {
        merged.tenantHeaderName.should.equal('');
    });
});

describe('when the backend has no context descriptor', () => {
    const before = settingsWith({
        tenantHeaderName: 'x-mine',
        replaceIdentityHeaders: true,
        headers: [
            { name: 'x-client-id', value: 'a', defaultValue: 'a', description: '', source: 'arc' },
            { name: 'mine', value: 'b', description: '', source: 'custom' },
        ],
    });
    const merged = mergeArcSourcedSettings(before, sources({}));

    it('should drop the arc headers and keep the custom ones', () => {
        merged.headers.map(_ => _.name).should.deep.equal(['mine']);
    });

    it('should keep the tenant header as it was and send the Microsoft identity headers again', () => {
        merged.tenantHeaderName.should.equal('x-mine');
        merged.replaceIdentityHeaders.should.equal(false);
    });
});

describe('when reading the context failed', () => {
    const before = settingsWith({
        tenantHeaderName: 'x-mine',
        replaceIdentityHeaders: true,
        headers: [{ name: 'x-client-id', value: 'a', defaultValue: 'a', description: '', source: 'arc' }],
    });
    const merged = mergeArcSourcedSettings(before, sources({ contextFailed: true }));

    it('should keep everything as it was', () => {
        merged.headers.should.deep.equal(before.headers);
        merged.tenantHeaderName.should.equal('x-mine');
        merged.replaceIdentityHeaders.should.equal(true);
    });
});

describe('when the backend declares a header the developer already saved, in a different case', () => {
    const before = settingsWith({ headers: [{ name: 'X-Client-Id', value: 'mine', description: '', source: 'custom' }] });
    const merged = mergeArcSourcedSettings(before, sources({ context }));

    it('should keep only the developer\'s row for that name', () => {
        merged.headers.filter(_ => _.name.toLowerCase() === 'x-client-id').should.have.length(1);
    });

    it('should send the developer\'s value', () => {
        buildAdditionalHeaders(merged)['X-Client-Id'].should.equal('mine');
        Object.keys(buildAdditionalHeaders(merged)).should.not.include('x-client-id');
    });
});
