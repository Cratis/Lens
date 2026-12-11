import { describe, it } from 'vitest';
import { NO_OVERRIDES, withAudienceSwitch, withPathSwitch } from '../availability';
import { allowedSwitches, normalizePermission, permittedOverrides } from '../overrideEncoding';

const overrides = withPathSwitch(withPathSwitch(withAudienceSwitch(withAudienceSwitch(NO_OVERRIDES, 'Plus', 'on'), 'Preview', 'off'), 'Fleet', 'on'), 'Crew', 'off');

describe('when the permission is widen', () => {
    it('should offer switching on and off', () => allowedSwitches('widen').should.deep.equal(['auto', 'on', 'off']));
    it('should keep every override', () => permittedOverrides(overrides, 'widen').should.deep.equal(overrides));
});

describe('when the permission is narrow', () => {
    it('should offer switching off only', () => allowedSwitches('narrow').should.deep.equal(['auto', 'off']));
    it('should keep only what is switched off', () => permittedOverrides(overrides, 'narrow').should.deep.equal({
        enabledAudiences: [],
        disabledAudiences: ['Preview'],
        enabledPaths: [],
        disabledPaths: ['Crew'],
    }));
});

describe('when the permission is none', () => {
    it('should offer nothing', () => allowedSwitches('none').should.deep.equal([]));
    it('should keep no override', () => permittedOverrides(overrides, 'none').should.deep.equal(NO_OVERRIDES));
});

describe('when the permission is not one Lens knows', () => {
    it('should read it as none', () => normalizePermission('everything').should.equal('none'));
});
