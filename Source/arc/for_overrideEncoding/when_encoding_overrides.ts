import { describe, it } from 'vitest';
import { NO_OVERRIDES, withAudienceSwitch, withPathSwitch } from '../availability';
import { encodeOverrides, OverrideManifest } from '../overrideEncoding';

// The interoperability vector published with Arc's v1 encoding: Plus on and Fleet/Billing off.
const PUBLISHED: OverrideManifest = {
    manifestVersion: '69cd5d8b63aa83f5',
    entries: ['audience:Plus', 'audience:Preview', 'part:Fleet', 'part:Fleet/Billing'],
};

const EIGHT_ENTRIES: OverrideManifest = {
    manifestVersion: '0123456789abcdef',
    entries: ['audience:A', 'audience:B', 'audience:C', 'audience:D', 'part:E', 'part:F', 'part:G', 'part:H'],
};

describe('when encoding the published vector', () => {
    const overrides = withPathSwitch(withAudienceSwitch(NO_OVERRIDES, 'Plus', 'on'), 'Fleet/Billing', 'off');

    it('should produce the value Arc and AuthProxy agree on', () => encodeOverrides(overrides, PUBLISHED)!.should.equal('v1.69cd5d8b63aa83f5.gQ'));
});

describe('when encoding no overrides', () => {
    it('should clear them', () => (encodeOverrides(NO_OVERRIDES, PUBLISHED) === null).should.be.true);
});

describe('when encoding an entry in the second byte only', () => {
    const overrides = withPathSwitch(NO_OVERRIDES, 'G', 'off');

    // part:G is entry 6: byte 0 is zero and byte 1 holds 10 in bits 4-5.
    it('should keep the leading zero byte', () => encodeOverrides(overrides, EIGHT_ENTRIES)!.should.equal('v1.0123456789abcdef.ACA'));
});

describe('when encoding an entry in the first byte only', () => {
    const overrides = withAudienceSwitch(NO_OVERRIDES, 'A', 'on');

    it('should leave the trailing zero byte out', () => encodeOverrides(overrides, EIGHT_ENTRIES)!.should.equal('v1.0123456789abcdef.AQ'));
});

describe('when an audience is both switched on and off', () => {
    const overrides = { ...NO_OVERRIDES, enabledAudiences: ['A'], disabledAudiences: ['A'] };

    it('should encode it as off, since off wins', () => encodeOverrides(overrides, EIGHT_ENTRIES)!.should.equal('v1.0123456789abcdef.Ag'));
});

describe('when an override names something the manifest does not list', () => {
    const overrides = withPathSwitch(withAudienceSwitch(NO_OVERRIDES, 'Unknown', 'on'), 'Elsewhere', 'off');

    it('should leave it out', () => (encodeOverrides(overrides, PUBLISHED) === null).should.be.true);
});
