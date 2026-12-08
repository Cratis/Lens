import { afterEach, beforeEach, describe, it } from 'vitest';
import { aTenant, aUser, installChromeStub, settingsWith, uninstallChromeStub } from '../../testing/chromeStub';
import { buildHeaderRules, DOCUMENT_RULE_OFFSET, RULE_ADDITIONAL_HEADERS, RULE_TENANT_HEADER, RULE_USER_HEADERS } from '../headerRules';

function headerValue(rule: chrome.declarativeNetRequest.Rule, header: string): string | undefined {
    return rule.action.requestHeaders?.find(_ => _.header === header)?.value;
}

describe('when a user and a tenant are selected against an arc host', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            arcBaseUrl: 'https://arc.example.com:5000/some/path',
            users: [aUser()],
            tenants: [aTenant()],
            activeUserId: 'user-1',
            activeTenantId: 'tenant-1',
        }));
    });

    afterEach(() => uninstallChromeStub());

    it('should install one rule for identity and one for tenancy, and the same two for the pages of the application', () => {
        rules.map(_ => _.id).should.deep.equal([
            RULE_USER_HEADERS,
            RULE_TENANT_HEADER,
            RULE_USER_HEADERS + DOCUMENT_RULE_OFFSET,
            RULE_TENANT_HEADER + DOCUMENT_RULE_OFFSET,
        ]);
    });

    it('should scope every rule to the configured host', () => {
        rules.every(_ => _.condition.urlFilter === '||arc.example.com:5000').should.equal(true);
    });

    // An observable query over a WebSocket authenticates once, on the handshake.
    it('should apply to xhr and websocket handshakes', () => {
        rules.filter(_ => _.id < DOCUMENT_RULE_OFFSET)
            .every(_ => (_.condition.resourceTypes ?? []).join(',') === 'xmlhttprequest,websocket').should.equal(true);
    });

    it('should carry the selected user identity', () => {
        headerValue(rules[0], 'X-MS-CLIENT-PRINCIPAL-ID')!.should.equal('user-1');
        headerValue(rules[0], 'X-MS-CLIENT-PRINCIPAL-NAME')!.should.equal('ada@example.com');
    });

    it('should encode the client principal as base64 json', () => {
        const principal = JSON.parse(atob(headerValue(rules[0], 'X-MS-CLIENT-PRINCIPAL')!));
        principal.userId.should.equal('user-1');
        principal.userRoles.should.deep.equal(['admin']);
    });

    it('should carry the tenant under the configured header name', () => {
        headerValue(rules[1], 'x-cratis-tenant-id')!.should.equal('tenant-1');
    });
});

describe('when a page origin is known', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            arcBaseUrl: 'https://arc.example.com',
            arcPageOrigin: 'http://localhost:9000',
            users: [aUser()],
            activeUserId: 'user-1',
        }));
    });

    afterEach(() => uninstallChromeStub());

    // Scoping by initiator is tighter than scoping by target: it limits the headers to requests the Arc app
    // itself makes, rather than to anything anyone sends to that host.
    it('should scope the rule to requests initiated by the page', () => {
        rules[0].condition.initiatorDomains!.should.deep.equal(['localhost']);
    });

    it('should apply to websocket handshakes the page opens', () => {
        rules[0].condition.resourceTypes!.should.include('websocket');
    });
});

describe('when a tenant is selected but no tenant header name is configured', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            tenantHeaderName: '',
            tenants: [aTenant()],
            activeTenantId: 'tenant-1',
        }));
    });

    afterEach(() => uninstallChromeStub());

    it('should install no tenancy rule', () => {
        rules.should.have.lengthOf(0);
    });
});

describe('when the selected user is no longer in the roster', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            users: [aUser({ id: 'user-2' })],
            activeUserId: 'user-1',
        }));
    });

    afterEach(() => uninstallChromeStub());

    it('should install no identity rule', () => {
        rules.should.have.lengthOf(0);
    });
});

describe('when the backend supplies additional and identity headers', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            arcBaseUrl: 'https://arc.example.com:5000',
            users: [aUser({ id: 'user-1' })],
            tenants: [aTenant({ id: 'tenant-1' })],
            activeUserId: 'user-1',
            activeTenantId: 'tenant-1',
            replaceIdentityHeaders: true,
            headers: [{ name: 'x-client-id', value: '{user.id}', description: '', source: 'arc' }],
        }));
    });

    afterEach(() => uninstallChromeStub());

    it('should install a rule for tenancy and one for the additional headers, and none for the Microsoft identity', () => {
        rules.filter(_ => _.id < DOCUMENT_RULE_OFFSET).map(_ => _.id).should.deep.equal([RULE_TENANT_HEADER, RULE_ADDITIONAL_HEADERS]);
    });

    it('should carry the additional header with its variables filled', () => {
        headerValue(rules[1], 'x-client-id')!.should.equal('user-1');
    });
});

// A server-rendered application (Phoenix LiveView, Razor, Blazor Server) decides who you are on the request for the
// page itself, so the navigation carries the selected context, and only for the application's own origin.
describe('when the page of a server-rendered application is opened', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            arcBaseUrl: 'http://localhost:4000',
            arcPageOrigin: 'http://localhost:4000',
            users: [aUser({ id: 'user-1' })],
            tenants: [aTenant({ id: 'tenant-1' })],
            activeUserId: 'user-1',
            activeTenantId: 'tenant-1',
            headers: [{ name: 'x-client-id', value: '{user.id}', description: '', source: 'arc' }],
        }));
    });

    afterEach(() => uninstallChromeStub());

    const documentRules = () => rules.filter(_ => _.id >= DOCUMENT_RULE_OFFSET);

    it('should add a rule for the page next to each rule for the requests it makes', () => {
        documentRules().map(_ => _.id - DOCUMENT_RULE_OFFSET).should.deep.equal(rules.filter(_ => _.id < DOCUMENT_RULE_OFFSET).map(_ => _.id));
    });

    it('should apply to the navigation and nothing else', () => {
        documentRules().every(_ => (_.condition.resourceTypes ?? []).join(',') === 'main_frame').should.equal(true);
    });

    it('should be scoped to the origin of the page, with its port', () => {
        documentRules().every(_ => _.condition.urlFilter === '||localhost:4000').should.equal(true);
    });

    it('should carry the same identity, tenant and additional headers as the requests', () => {
        const byId = (id: number) => rules.find(_ => _.id === id)!;
        byId(RULE_USER_HEADERS + DOCUMENT_RULE_OFFSET).action.requestHeaders!
            .should.deep.equal(byId(RULE_USER_HEADERS).action.requestHeaders);
        headerValue(byId(RULE_ADDITIONAL_HEADERS + DOCUMENT_RULE_OFFSET), 'x-client-id')!.should.equal('user-1');
    });
});

describe('when the page origin differs from the backend host', () => {
    beforeEach(() => installChromeStub());
    afterEach(() => uninstallChromeStub());

    it('should scope the page rules to the page and not to the backend', () => {
        const rules = buildHeaderRules(settingsWith({
            arcBaseUrl: 'https://api.example.com:5000',
            arcPageOrigin: 'http://localhost:9000',
            users: [aUser()],
            activeUserId: 'user-1',
        }));
        rules.find(_ => _.id === RULE_USER_HEADERS + DOCUMENT_RULE_OFFSET)!.condition.urlFilter!.should.equal('||localhost:9000');
    });
});
