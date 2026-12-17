import { describe, it } from 'vitest';
import { createLoadGuard } from '../loadGuard';

describe('when the first refresh finishes after the second and the user edits again', () => {
    const guard = createLoadGuard();
    const first = guard.begin();
    guard.noteEdit();
    const second = guard.begin();
    const secondAccepted = second.isCurrent() && !second.editedSince();
    guard.noteEdit();

    it('should ignore the first refresh as obsolete', () => first.isCurrent().should.be.false);
    it('should accept the second refresh when nothing was edited since it started', () => secondAccepted.should.be.true);
});

describe('when the user edits while a refresh is in flight', () => {
    const guard = createLoadGuard();
    const load = guard.begin();
    guard.noteEdit();

    it('should still be the current load', () => load.isCurrent().should.be.true);
    it('should keep the local edit instead of the loaded overrides', () => load.editedSince().should.be.true);
});

describe('when nothing was edited during a refresh', () => {
    const load = createLoadGuard().begin();

    it('should take the loaded overrides', () => {
        load.isCurrent().should.be.true;
        load.editedSince().should.be.false;
    });
});
