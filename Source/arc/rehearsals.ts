import { normalizeAccess, readRefusal, RehearsalAccess, RehearsalRefusedError } from './refusals';
import { ArcTransport, readError } from './transport';

// The wire contract shared with Arc and AuthProxy (Cratis/Architecture#71). Lens never sends `x-cratis-branch`:
// branches are internal to the application and never selectable from outside.
export const REHEARSAL_HEADER = 'x-cratis-rehearsal';
export const AVAILABILITY_OVERRIDES_HEADER = 'x-cratis-availability-overrides';

export const REHEARSALS_ENDPOINT = '/.cratis/rehearsals';
export const SELECT_REHEARSAL_ENDPOINT = '/.cratis/select-rehearsal';

export interface Rehearsal {
    name: string;
    description: string;
    grants: string[];
    suspends: string[];
    // Whether the caller may select it, as the application decides it for them.
    access: RehearsalAccess;
}

const REHEARSAL_NAME = /^[A-Za-z][A-Za-z0-9-]{0,31}$/;
const RESERVED_NAMES = ['production', 'main'];

// Absent is production, and `Production` and `Main` are never rehearsal names. A name that breaks the rules would be
// refused by the application, so Lens neither offers nor sends one.
export function isRehearsalName(value: unknown): value is string {
    return typeof value === 'string' && REHEARSAL_NAME.test(value) && !RESERVED_NAMES.includes(value.toLowerCase());
}

function strings(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((_): _ is string => typeof _ === 'string') : [];
}

export function normalizeRehearsals(value: unknown): Rehearsal[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .filter((_): _ is Record<string, unknown> => typeof _ === 'object' && _ !== null && isRehearsalName((_ as Record<string, unknown>).name))
        .map(_ => ({
            name: _.name as string,
            description: typeof _.description === 'string' ? _.description : '',
            grants: strings(_.grants),
            suspends: strings(_.suspends),
            access: normalizeAccess(_.access),
        }));
}

export async function fetchRehearsals(transport: ArcTransport): Promise<Rehearsal[]> {
    const response = await transport.request(REHEARSALS_ENDPOINT);
    if (response.status !== 200) {
        throw new Error(readError(response, 'list the rehearsals'));
    }

    return normalizeRehearsals(response.body);
}

// Behind AuthProxy the selection lives in its sealed `.cratis-rehearsal` cookie, confirmed against the application.
// Null leaves the rehearsal for production. Answers with the rehearsal now in force, in the application's spelling.
export async function selectRehearsalThroughProxy(transport: ArcTransport, rehearsal: string | null): Promise<string | null> {
    const response = await transport.request(SELECT_REHEARSAL_ENDPOINT, { method: 'POST', body: { rehearsal } });
    if (response.status !== 200) {
        const action = rehearsal === null ? 'leave the rehearsal' : `select the rehearsal ${rehearsal}`;
        const refusal = readRefusal(response.body);
        throw refusal === undefined ? new Error(readError(response, action)) : new RehearsalRefusedError(refusal, action);
    }

    const body = response.body as Record<string, unknown> | undefined;
    if (rehearsal === null) {
        return null;
    }

    return isRehearsalName(body?.rehearsal) ? body.rehearsal : rehearsal;
}
