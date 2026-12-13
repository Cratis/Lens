import { describe, it } from 'vitest';
import { readRefusal } from '../refusals';

describe('when reading a refusal', () => {
    it('should take the refusal', () => readRefusal({ refusal: 'not-available', error: 'not-available' })!.should.equal('not-available'));
    it('should pass a refusal added later through', () => readRefusal({ refusal: 'some-later-refusal' })!.should.equal('some-later-refusal'));
    it('should read an earlier AuthProxy operator lock as the lock being closed', () => readRefusal({ error: 'disabled-by-operator' })!.should.equal('operator-lock-closed'));
    it('should not take a badly shaped refusal', () => (readRefusal({ refusal: '<b>Ask me</b>' }) === undefined).should.be.true);
    it('should not take an error that is not a refusal', () => (readRefusal({ error: 'same-origin-required' }) === undefined).should.be.true);
    it('should not take a body that is not JSON', () => (readRefusal(undefined) === undefined).should.be.true);
});
