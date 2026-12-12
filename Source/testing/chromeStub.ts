import { ExtensionSettings, Tenant, UserProfile } from '../shared/types';

/**
 * The slice of the chrome extension API the specs exercise. Only what the code under test actually touches
 * is modeled -- a stub that grows past that stops being a stub and starts being a second implementation.
 */
export interface ChromeStub {
    localStore: Record<string, unknown>;
    syncStore: Record<string, unknown>;

    /** Set to make every subsequent write to storage.local reject, the way an over-quota write does. */
    localWriteFailure: Error | null;

    removedCookies: { url: string; name: string }[];
    cookiesByUrl: Record<string, chrome.cookies.Cookie[]>;

    /** What chrome.tabs.query answers. */
    tabs: chrome.tabs.Tab[];
    reloadedTabs: number[];
    /** The tab each injected script ran in. The script itself runs here, against the global fetch. */
    scriptedTabs: number[];
}

export function installChromeStub(): ChromeStub {
    const stub: ChromeStub = {
        localStore: {},
        syncStore: {},
        localWriteFailure: null,
        removedCookies: [],
        cookiesByUrl: {},
        tabs: [],
        reloadedTabs: [],
        scriptedTabs: [],
    };

    const readArea = (store: Record<string, unknown>) => (key: string) =>
        Promise.resolve(store[key] === undefined ? {} : { [key]: store[key] });

    const writeArea = (store: Record<string, unknown>, getFailure: () => Error | null = () => null) =>
        (items: Record<string, unknown>) => {
            const failure = getFailure();
            if (failure) {
                return Promise.reject(failure);
            }

            Object.assign(store, items);
            return Promise.resolve();
        };

    (globalThis as Record<string, unknown>).chrome = {
        storage: {
            local: { get: readArea(stub.localStore), set: writeArea(stub.localStore, () => stub.localWriteFailure) },
            sync: { get: readArea(stub.syncStore), set: writeArea(stub.syncStore) },
        },
        cookies: {
            getAll: ({ url }: { url: string }) => Promise.resolve(stub.cookiesByUrl[url] ?? []),
            remove: ({ url, name }: { url: string; name: string }) => {
                stub.removedCookies.push({ url, name });
                return Promise.resolve(null);
            },
        },
        tabs: {
            query: () => Promise.resolve(stub.tabs),
            reload: (tabId: number) => {
                stub.reloadedTabs.push(tabId);
                return Promise.resolve();
            },
        },
        scripting: {
            executeScript: async ({ target, func, args }: { target: { tabId: number }; func: (...values: unknown[]) => unknown; args?: unknown[] }) => {
                stub.scriptedTabs.push(target.tabId);
                return [{ result: await func(...(args ?? [])) }];
            },
        },
        declarativeNetRequest: {
            ResourceType: { XMLHTTPREQUEST: 'xmlhttprequest', WEBSOCKET: 'websocket', MAIN_FRAME: 'main_frame' },
            RuleActionType: { MODIFY_HEADERS: 'modifyHeaders' },
            HeaderOperation: { SET: 'set' },
        },
    };

    return stub;
}

export function uninstallChromeStub(): void {
    delete (globalThis as Record<string, unknown>).chrome;
}

export function aUser(overrides: Partial<UserProfile> = {}): UserProfile {
    return {
        id: 'user-1',
        name: 'ada@example.com',
        displayName: 'Ada Lovelace',
        identityProvider: 'aad',
        roles: ['admin'],
        claims: [{ type: 'role', value: 'admin' }],
        applicationProperties: {},
        identityDetails: {},
        imageUrl: '',
        source: 'arc',
        ...overrides,
    };
}

export function aTenant(overrides: Partial<Tenant> = {}): Tenant {
    return {
        id: 'tenant-1',
        name: 'Contoso',
        description: '',
        imageUrl: '',
        source: 'arc',
        ...overrides,
    };
}

export function settingsWith(overrides: Partial<ExtensionSettings> = {}): ExtensionSettings {
    return {
        users: [],
        tenants: [],
        activeUserId: '',
        activeTenantId: '',
        tenantHeaderName: 'x-cratis-tenant-id',
        headers: [],
        replaceIdentityHeaders: false,
        arcBaseUrl: 'http://localhost:5000',
        arcPageOrigin: '',
        directSelections: {},
        ...overrides,
    };
}
