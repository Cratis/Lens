import { describe, it } from 'vitest';
import { describeRefusal } from '../refusals';

describe('when describing a refusal', () => {
    it('should send the user to the operator when it is not available to them', () => describeRefusal('not-available').should.equal('Not available to you - ask the operator'));
    it('should send the user to the application owner when it is not permitted', () => describeRefusal('forbidden').should.equal('Not permitted - ask the application owner'));
    it('should say selection is closed when the operator lock is closed', () => describeRefusal('operator-lock-closed').should.equal('Rehearsal selection is closed for this environment'));
    it('should still show a refusal it does not know', () => describeRefusal('some-later-refusal').should.contain('some-later-refusal'));
});
