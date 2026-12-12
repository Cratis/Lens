import { describe, it } from 'vitest';
import { normalizeRehearsals } from '../rehearsals';

describe('when reading the declared rehearsals', () => {
    const rehearsals = normalizeRehearsals([
        { name: 'Staging', description: 'Against partners\' test systems', grants: ['Preview'], suspends: ['Payments/Settlement'] },
        { name: 'Demo' },
        { name: 'Production' },
        { name: 'main' },
        { name: '1st' },
        { name: 'with space' },
        { name: 'A'.repeat(33) },
        'Staging',
    ]);

    it('should keep the rehearsals with their presets', () => rehearsals.should.deep.equal([
        { name: 'Staging', description: 'Against partners\' test systems', grants: ['Preview'], suspends: ['Payments/Settlement'] },
        { name: 'Demo', description: '', grants: [], suspends: [] },
    ]));
});

describe('when the listing is not a list', () => {
    it('should offer no rehearsals', () => normalizeRehearsals({ rehearsals: [] }).should.deep.equal([]));
});
