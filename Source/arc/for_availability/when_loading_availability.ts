import { describe, it } from 'vitest';
import { ArcTransport, TransportResponse } from '../transport';
import { AVAILABILITY_MODEL_ENDPOINT, AvailabilityToolsUnavailableError, loadAvailability, STRUCTURE_ENDPOINT } from '../availability';

type Answer = { status: number; delay: number; body?: unknown };

function transportAnswering(structure: Answer, model: Answer): ArcTransport {
    const answers: Record<string, Answer> = { [STRUCTURE_ENDPOINT]: structure, [AVAILABILITY_MODEL_ENDPOINT]: model };
    return {
        behindProxy: false,
        request: (path: string) => new Promise<TransportResponse>(resolve => {
            const answer = answers[path];
            setTimeout(() => resolve({ status: answer.status, body: answer.body ?? {} }), answer.delay);
        }),
    };
}

async function failure(call: () => Promise<unknown>): Promise<unknown> {
    try {
        await call();
        return undefined;
    } catch (error) {
        return error;
    }
}

describe('when both discovery calls answer 404', () => {
    for (const [order, structureDelay, modelDelay] of [['structure first', 0, 10], ['model first', 10, 0]] as const) {
        it(`should say the tools are unavailable when the ${order}`, async () => {
            const error = await failure(() => loadAvailability(transportAnswering({ status: 404, delay: structureDelay }, { status: 404, delay: modelDelay })));
            (error instanceof AvailabilityToolsUnavailableError).should.be.true;
        });
    }
});

describe('when one discovery call fails on the server', () => {
    for (const [order, structureDelay, modelDelay] of [['structure first', 0, 10], ['model first', 10, 0]] as const) {
        it(`should show the server failure when the ${order}`, async () => {
            const error = await failure(() => loadAvailability(transportAnswering({ status: 500, delay: structureDelay }, { status: 404, delay: modelDelay })));
            (error instanceof AvailabilityToolsUnavailableError).should.be.false;
            String(error).should.contain('HTTP 500');
        });
    }
});

describe('when both discovery calls succeed', () => {
    it('should return the structure and the model', async () => {
        const loaded = await loadAvailability(transportAnswering(
            { status: 200, delay: 0, body: { modules: [{ name: 'Fleet', path: 'Fleet', features: [], slices: [] }] } },
            { status: 200, delay: 0, body: { overrides: {}, audiences: [], manifestVersion: 'v', entries: [] } }));
        loaded.structure.modules.map(_ => _.name).should.deep.equal(['Fleet']);
        loaded.model.manifestVersion.should.equal('v');
    });
});
