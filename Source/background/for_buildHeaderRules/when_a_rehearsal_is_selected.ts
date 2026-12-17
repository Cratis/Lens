import { afterEach, beforeEach, describe, it } from 'vitest';
import { installChromeStub, settingsWith, uninstallChromeStub } from '../../testing/chromeStub';
import { buildHeaderRules, DOCUMENT_RULE_OFFSET, RULE_REHEARSAL_HEADERS } from '../headerRules';

const PAGE = 'http://localhost:9000';
const SELECTIONS = { [PAGE]: { rehearsal: 'Staging', availabilityOverrides: 'v1.69cd5d8b63aa83f5.gQ' } };

function headersOf(rule: chrome.declarativeNetRequest.Rule): Record<string, string> {
    return Object.fromEntries((rule.action.requestHeaders ?? []).map(_ => [_.header, _.value ?? '']));
}

describe('when a rehearsal and overrides are selected for the page', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            arcBaseUrl: PAGE,
            arcPageOrigin: PAGE,
            directSelections: SELECTIONS,
        }));
    });

    afterEach(() => uninstallChromeStub());

    it('should install the rehearsal rule for requests and for the pages of the application', () => rules.map(_ => _.id).should.deep.equal([
        RULE_REHEARSAL_HEADERS,
        RULE_REHEARSAL_HEADERS + DOCUMENT_RULE_OFFSET,
    ]));
    it('should target only the app origin for requests and navigations', () => rules.map(_ => _.condition.urlFilter).should.deep.equal([
        '|http://localhost:9000/',
        '|http://localhost:9000/',
    ]));
    it('should carry the rehearsal and the overrides', () => headersOf(rules[0]).should.deep.equal({
        'x-cratis-rehearsal': 'Staging',
        'x-cratis-availability-overrides': 'v1.69cd5d8b63aa83f5.gQ',
    }));
    it('should never carry a branch', () => rules.some(_ => 'x-cratis-branch' in headersOf(_)).should.be.false);
});

describe('when the page and API have different origins', () => {
    beforeEach(() => {
        installChromeStub();
    });
    afterEach(() => uninstallChromeStub());

    it.each([
        ['http://localhost:5000/api', '|http://localhost:5000/'],
        ['https://api.example.com:443/app', '|https://api.example.com/'],
    ])('should scope page requests to the exact origin of %s', (arcBaseUrl, urlFilter) => {
        const rules = buildHeaderRules(settingsWith({ arcBaseUrl, arcPageOrigin: PAGE, directSelections: SELECTIONS }));

        rules.should.have.lengthOf(1);
        rules[0].condition.should.include({ urlFilter });
        rules[0].condition.initiatorDomains!.should.deep.equal(['localhost']);
    });
});

describe('when the API origin is unknown', () => {
    beforeEach(() => {
        installChromeStub();
    });
    afterEach(() => uninstallChromeStub());

    it.each(['', 'not a URL', 'file:///api'])('should not install rehearsal rules for %j', arcBaseUrl => {
        const rules = buildHeaderRules(settingsWith({ arcBaseUrl, arcPageOrigin: PAGE, directSelections: SELECTIONS }));

        rules.should.be.empty;
    });
});

describe('when a rehearsal is selected for another application', () => {
    let rules: chrome.declarativeNetRequest.Rule[];

    beforeEach(() => {
        installChromeStub();
        rules = buildHeaderRules(settingsWith({
            arcPageOrigin: PAGE,
            directSelections: { 'http://localhost:9100': { rehearsal: 'Staging', availabilityOverrides: '' } },
        }));
    });

    afterEach(() => uninstallChromeStub());

    it('should not send it to this one', () => rules.should.deep.equal([]));
});
