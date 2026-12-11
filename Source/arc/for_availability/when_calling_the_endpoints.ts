import { afterEach, describe, it } from 'vitest';
import {
    applyOverridesThroughProxy,
    AvailabilityToolsUnavailableError,
    fetchAvailabilityModel,
    fetchStructure,
} from '../availability';
import { directTransport } from '../transport';

const originalFetch = globalThis.fetch;
let requests: { url: string; init?: RequestInit }[] = [];

function respond(status: number, body: unknown) {
    requests = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
        requests.push({ url, init });
        return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
}

async function failure(call: () => Promise<unknown>): Promise<unknown> {
    try {
        await call();
        return undefined;
    } catch (error) {
        return error;
    }
}

afterEach(() => {
    globalThis.fetch = originalFetch;
});

describe('when fetching the structure', () => {
    it('should read it from the structure endpoint, sending the headers', async () => {
        respond(200, { modules: [{ name: 'Fleet', path: 'Fleet', features: [], slices: [] }] });
        const structure = await fetchStructure(directTransport('http://host/', { 'x-tenant': 'acme' }));

        requests[0].url.should.equal('http://host/.cratis/structure');
        (requests[0].init!.headers as Record<string, string>)['x-tenant'].should.equal('acme');
        structure.modules.map(_ => _.name).should.deep.equal(['Fleet']);
    });

    it('should fail on an error status', async () => {
        respond(500, {});
        String(await failure(() => fetchStructure(directTransport('http://host')))).should.contain('HTTP 500');
    });
});

describe('when fetching the availability model', () => {
    it('should read the overrides in force, the audiences and what overrides are encoded against', async () => {
        respond(200, {
            overrides: { enabledAudiences: ['Plus'] },
            audiences: [{ name: 'Plus', description: 'Paid' }],
            manifestVersion: '69cd5d8b63aa83f5',
            entries: ['audience:Plus', 'part:Fleet'],
        });
        const model = await fetchAvailabilityModel(directTransport('http://host'));

        requests[0].url.should.equal('http://host/.cratis/availability/model');
        model.overrides.enabledAudiences.should.deep.equal(['Plus']);
        model.audiences.should.deep.equal([{ name: 'Plus', description: 'Paid', source: '' }]);
        model.manifestVersion.should.equal('69cd5d8b63aa83f5');
        model.entries.should.deep.equal(['audience:Plus', 'part:Fleet']);
    });

    it('should say the tools are unavailable when the application does not map them', async () => {
        respond(404, {});
        ((await failure(() => fetchAvailabilityModel(directTransport('http://host')))) instanceof AvailabilityToolsUnavailableError).should.be.true;
    });

    it('should say the tools are unavailable when the caller may not use them', async () => {
        respond(403, {});
        ((await failure(() => fetchAvailabilityModel(directTransport('http://host')))) instanceof AvailabilityToolsUnavailableError).should.be.true;
    });
});

describe('when applying overrides through AuthProxy', () => {
    it('should post the encoded value as JSON', async () => {
        respond(200, { overrides: 'v1.69cd5d8b63aa83f5.gQ', overridePermission: 'widen' });
        await applyOverridesThroughProxy(directTransport('http://host'), 'v1.69cd5d8b63aa83f5.gQ');

        requests[0].url.should.equal('http://host/.cratis/availability-overrides');
        requests[0].init!.method!.should.equal('POST');
        JSON.parse(String(requests[0].init!.body)).should.deep.equal({ overrides: 'v1.69cd5d8b63aa83f5.gQ' });
    });

    it('should report why AuthProxy refused them', async () => {
        respond(403, { error: 'not-allowed' });
        String(await failure(() => applyOverridesThroughProxy(directTransport('http://host'), null))).should.contain('not-allowed');
    });
});
