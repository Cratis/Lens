import { describe, it } from 'vitest';
import { interpolateHeaderValue } from '../headerTemplates';
import { aTenant, aUser } from '../../testing/chromeStub';

const user = aUser({
    id: 'u-1',
    name: 'ada@example.com',
    displayName: 'Ada Lovelace',
    roles: ['admin', 'staff'],
    claims: [{ type: 'org_id', value: 'org-7' }],
    identityDetails: { team: 'maths' },
    applicationProperties: { region: 'eu' },
});
const tenant = aTenant({ id: 'acme', name: 'Acme Shipping' });
const context = { user, tenant, clientPrincipal: () => 'PRINCIPAL' };

describe('when interpolating a header value', () => {
    it('should fill the user and tenant variables', () => {
        interpolateHeaderValue('{user.id}|{user.name}|{user.displayName}|{tenant.id}|{tenant.name}', context)!
            .should.equal('u-1|ada@example.com|Ada Lovelace|acme|Acme Shipping');
    });

    it('should join the roles with commas', () => {
        interpolateHeaderValue('{user.roles}', context)!.should.equal('admin,staff');
    });

    it('should read a claim by its type', () => {
        interpolateHeaderValue('{user.claims.org_id}', context)!.should.equal('org-7');
    });

    it('should read identity details and application properties', () => {
        interpolateHeaderValue('{user.details.team}-{user.details.region}', context)!.should.equal('maths-eu');
    });

    it('should use the client principal the caller builds', () => {
        interpolateHeaderValue('{user.clientPrincipal}', context)!.should.equal('PRINCIPAL');
    });

    it('should keep literal text around variables', () => {
        interpolateHeaderValue('Bearer dev-{user.id}', context)!.should.equal('Bearer dev-u-1');
    });

    it('should return a plain value as it is', () => {
        interpolateHeaderValue('fixed', context)!.should.equal('fixed');
    });
});

describe('when a variable cannot be filled', () => {
    it('should give no value for an unknown claim', () => {
        (interpolateHeaderValue('{user.claims.nope}', context) === undefined).should.equal(true);
    });

    it('should give no value for an unknown variable', () => {
        (interpolateHeaderValue('{user.nothing}', context) === undefined).should.equal(true);
    });

    it('should give no value without an active user', () => {
        (interpolateHeaderValue('{user.id}', { tenant }) === undefined).should.equal(true);
    });

    it('should give no value without an active tenant', () => {
        (interpolateHeaderValue('{tenant.id}', { user }) === undefined).should.equal(true);
    });

    it('should give no value for a blank result', () => {
        (interpolateHeaderValue('   ', context) === undefined).should.equal(true);
    });
});
