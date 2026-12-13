import { describe, it } from 'vitest';
import { normalizeRehearsals } from '../rehearsals';

describe('when reading the declared rehearsals', () => {
    const rehearsals = normalizeRehearsals([
        { name: 'Staging', description: 'Against partners\' test systems', grants: ['Preview'], suspends: ['Payments/Settlement'], access: 'selectable' },
        { name: 'Demo' },
        { name: 'Production' },
        { name: 'main' },
        { name: '1st' },
        { name: 'with space' },
        { name: 'A'.repeat(33) },
        'Staging',
    ]);

    it('should keep the rehearsals with their presets', () => rehearsals.should.deep.equal([
        { name: 'Staging', description: 'Against partners\' test systems', grants: ['Preview'], suspends: ['Payments/Settlement'], access: 'selectable' },
        { name: 'Demo', description: '', grants: [], suspends: [], access: 'selectable' },
    ]));
});

describe('when reading what the caller may select', () => {
    const access = normalizeRehearsals([
        { name: 'Partners', access: 'not-available' },
        { name: 'Pilot', access: 'forbidden' },
        { name: 'Later', access: 'some-later-access' },
    ]).map(_ => _.access);

    it('should keep not-available and forbidden apart, and not offer an access it does not know', () => access.should.deep.equal(['not-available', 'forbidden', 'forbidden']));
});

describe('when the listing is not a list', () => {
    it('should offer no rehearsals', () => normalizeRehearsals({ rehearsals: [] }).should.deep.equal([]));
});
