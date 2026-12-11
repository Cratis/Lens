import { describe, it } from 'vitest';
import { settingsWith } from '../../testing/chromeStub';
import { resolveWatermark } from '../watermarks';

const PAGE = 'http://localhost:9000';
const selected = settingsWith({
    arcPageOrigin: PAGE,
    directSelections: { [PAGE]: { rehearsal: 'Staging', availabilityOverrides: '' } },
});

describe('when Lens sends a rehearsal to the page directly', () => {
    it('should show it', () => resolveWatermark(selected, {}, PAGE)!.should.equal('Staging'));
});

describe('when Lens sends a rehearsal to another page', () => {
    it('should show nothing', () => (resolveWatermark(selected, {}, 'http://localhost:9100') === null).should.be.true);
});

describe('when nothing is selected', () => {
    it('should show nothing, since the page runs in production', () => (resolveWatermark(settingsWith({ arcPageOrigin: PAGE }), {}, PAGE) === null).should.be.true);
});

describe('when AuthProxy reports a rehearsal for the page', () => {
    it('should show it', () => resolveWatermark(settingsWith(), { 'https://app.example.com': 'Demo' }, 'https://app.example.com')!.should.equal('Demo'));
});

describe('when AuthProxy reports production for a page Lens also has a rehearsal for', () => {
    // AuthProxy strips the header Lens would send, so what AuthProxy reports is what the page runs in.
    it('should show nothing', () => (resolveWatermark(selected, { [PAGE]: null }, PAGE) === null).should.be.true);
});
