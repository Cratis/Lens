import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import { SelectButton } from 'primereact/selectbutton';
import { Tree, TreeExpandedKeysType } from 'primereact/tree';
import { TreeNode } from 'primereact/treenode';
import {
    ApplicationStructure,
    AvailabilityAudience,
    AvailabilityOverrides,
    AvailabilityToolsUnavailableError,
    audienceSwitch,
    buildStructureTree,
    countOverrides,
    effectivePathSwitch,
    loadAvailability,
    NO_OVERRIDES,
    pathSwitch,
    StructureNodeData,
    Switch,
    withAudienceSwitch,
    withPathSwitch,
} from '../arc/availability';
import { createLoadGuard } from './loadGuard';
import { allowedSwitches, OverrideManifest } from '../arc/overrideEncoding';
import { applyOverrides, ArcConnection } from '../shared/arcConnection';
import { ExtensionSettings } from '../shared/types';
import './availability.css';

interface Props {
    connection: ArcConnection | null;
    settings: ExtensionSettings | null;
    onChange: (settings: ExtensionSettings) => void;
}

const NO_MANIFEST: OverrideManifest = { manifestVersion: '', entries: [] };

const SWITCH_OPTIONS: { label: string; value: Switch; title: string }[] = [
    { label: 'Auto', value: 'auto', title: 'Leave it to the application' },
    { label: 'On', value: 'on', title: 'Treat it as available' },
    { label: 'Off', value: 'off', title: 'Treat it as not available' },
];

const AUDIENCE_SWITCH_OPTIONS: { label: string; value: Switch; title: string }[] = [
    { label: 'Auto', value: 'auto', title: 'Whatever the caller really belongs to' },
    { label: 'On', value: 'on', title: 'Every caller belongs to it' },
    { label: 'Off', value: 'off', title: 'No caller belongs to it' },
];

function SwitchButton({ value, options, allowed, onChange, label }: {
    value: Switch;
    options: { label: string; value: Switch; title: string }[];
    allowed: Switch[];
    onChange: (value: Switch) => void;
    label: string;
}) {
    return (
        <SelectButton
            className="lens-availability-switch"
            value={value}
            options={options.map(option => ({ ...option, disabled: !allowed.includes(option.value) }))}
            optionLabel="label"
            optionValue="value"
            optionDisabled="disabled"
            disabled={allowed.length === 0}
            allowEmpty={false}
            aria-label={label}
            itemTemplate={option => <span title={option.title}>{option.label}</span>}
            onChange={event => {
                if (event.value) {
                    onChange(event.value as Switch);
                }
            }}
        />
    );
}

// Overrides apply to this browser only, and only as far as the caller is permitted.
function OverridesNotice({ supportsOverrides, connection }: { supportsOverrides: boolean; connection: ArcConnection }) {
    if (!supportsOverrides) {
        return <Message severity="info" text="This application does not support availability overrides per browser. It needs an Arc version with rehearsals." />;
    }

    switch (connection.status.overrides) {
        case 'widen':
            return null;
        case 'narrow':
            return <Message severity="info" text="You may only switch audiences and parts off here." />;
        default:
            return <Message severity="info" text={connection.status.overridesReason ?? 'You are not permitted to override availability here.'} />;
    }
}

export function AvailabilityView({ connection, settings, onChange }: Props) {
    const [structure, setStructure] = useState<ApplicationStructure>({ modules: [] });
    const [audiences, setAudiences] = useState<AvailabilityAudience[]>([]);
    const [overrides, setOverrides] = useState<AvailabilityOverrides>(NO_OVERRIDES);
    const [manifest, setManifest] = useState<OverrideManifest>(NO_MANIFEST);
    const [loading, setLoading] = useState(false);
    const [toolsUnavailable, setToolsUnavailable] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expandedKeys, setExpandedKeys] = useState<TreeExpandedKeysType>({});
    // Switches are sent one after the other, each built on the one before it, so a quick second click is not lost.
    const pending = useRef<Promise<unknown>>(Promise.resolve());
    const current = useRef<AvailabilityOverrides>(NO_OVERRIDES);
    // The settings each queued switch builds on: the last one saved, not the one the switch was clicked with.
    const latestSettings = useRef(settings);
    // Refreshes can finish in any order: only the newest counts, and none replaces what the user changed meanwhile.
    const loadGuard = useRef(createLoadGuard());

    useEffect(() => {
        latestSettings.current = settings;
    }, [settings]);

    const treeNodes = useMemo<TreeNode[]>(() => buildStructureTree(structure), [structure]);

    const load = useCallback(async () => {
        const ticket = loadGuard.current.begin();
        if (!connection) {
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);
        setToolsUnavailable(false);
        try {
            const { structure: loadedStructure, model } = await loadAvailability(connection.transport);
            if (!ticket.isCurrent()) {
                return;
            }

            setStructure(loadedStructure);
            setAudiences(model.audiences);
            setManifest({ manifestVersion: model.manifestVersion, entries: model.entries });
            if (!ticket.editedSince()) {
                current.current = model.overrides;
                setOverrides(model.overrides);
            }
        } catch (loadError) {
            if (!ticket.isCurrent()) {
                return;
            }

            if (loadError instanceof AvailabilityToolsUnavailableError) {
                setToolsUnavailable(true);
            } else {
                setError(String(loadError));
            }
            setStructure({ modules: [] });
            setAudiences([]);
            setManifest(NO_MANIFEST);
        } finally {
            if (ticket.isCurrent()) {
                setLoading(false);
            }
        }
    }, [connection]);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        const roots = treeNodes.reduce<Record<string, boolean>>((keys, node) => {
            if (typeof node.key === 'string') {
                keys[node.key] = true;
            }
            return keys;
        }, {});
        setExpandedKeys(previous => ({ ...roots, ...previous }));
    }, [treeNodes]);

    const apply = (change: (overrides: AvailabilityOverrides) => AvailabilityOverrides) => {
        if (!connection) {
            return;
        }

        loadGuard.current.noteEdit();
        const next = change(current.current);
        const previous = current.current;
        current.current = next;
        setOverrides(next);
        setError(null);
        pending.current = pending.current.then(async () => {
            try {
                const applied = await applyOverrides(connection, latestSettings.current!, next, manifest);
                if (applied.settings !== latestSettings.current) {
                    latestSettings.current = applied.settings;
                    onChange(applied.settings);
                }
                // The last request decides what is shown, so a slower earlier answer does not undo a later click.
                if (current.current === next) {
                    current.current = applied.overrides;
                    setOverrides(applied.overrides);
                }
            } catch (applyError) {
                if (current.current === next) {
                    current.current = previous;
                    setOverrides(previous);
                }
                setError(applyError instanceof AvailabilityToolsUnavailableError ? applyError.message : String(applyError));
            }
        });
    };

    const reset = () => apply(() => NO_OVERRIDES);

    const nodeTemplate = (node: TreeNode) => {
        const data = node.data as StructureNodeData;
        const own = pathSwitch(overrides, data.path);
        const effective = effectivePathSwitch(overrides, data.path);
        const inherited = effective.inheritedFrom !== undefined;
        const stateClass = effective.switch === 'off' ? 'is-off' : effective.switch === 'on' ? 'is-on' : '';
        return (
            <div className={`lens-availability-node ${stateClass}`}>
                <span className="lens-availability-node-label">
                    <i className={typeof node.icon === 'string' ? node.icon : undefined} aria-hidden="true" />
                    <span>{node.label}</span>
                    {data.kind === 'slice' && (
                        <span className="lens-availability-parts" title={data.parts.map(_ => `${_.kind}: ${_.fullName}`).join('\n')}>
                            {data.parts.length}
                        </span>
                    )}
                    {inherited && <span className="lens-availability-inherited" title={`Set on ${effective.inheritedFrom}`}>from {effective.inheritedFrom}</span>}
                </span>
                {offered && (
                    <SwitchButton
                        value={own}
                        options={SWITCH_OPTIONS}
                        allowed={allowed}
                        label={`Availability of ${data.path}`}
                        onChange={value => apply(previous => withPathSwitch(previous, data.path, value))}
                    />
                )}
            </div>
        );
    };

    const overrideCount = countOverrides(overrides);
    const supportsOverrides = manifest.manifestVersion.length > 0;
    const allowed = supportsOverrides && connection ? allowedSwitches(connection.status.overrides) : [];
    // Overrides are only offered where the caller may make them: in Development, or in a rehearsal that allows them
    // for the caller. Elsewhere the application runs as declared, and the notice says why.
    const offered = allowed.length > 0;

    return (
        <section className="lens-availability">
            <div className="lens-availability-toolbar">
                <Button
                    icon="pi pi-refresh"
                    label="Refresh"
                    size="small"
                    outlined
                    loading={loading}
                    onClick={() => void load()}
                />
                {offered && (
                    <Button
                        icon="pi pi-undo"
                        label={overrideCount > 0 ? `Reset ${overrideCount}` : 'Reset'}
                        size="small"
                        outlined
                        severity="secondary"
                        disabled={overrideCount === 0}
                        onClick={reset}
                    />
                )}
            </div>

            {!connection && <Message severity="info" text="Finding out what this application lets you switch..." />}
            {error && <Message severity="error" text={error} />}
            {toolsUnavailable && <Message severity="info" text={new AvailabilityToolsUnavailableError().message} />}
            {!loading && !toolsUnavailable && !error && connection && (
                <OverridesNotice supportsOverrides={supportsOverrides} connection={connection} />
            )}

            <h3 className="lens-availability-heading">Audiences</h3>
            {audiences.length === 0 && !loading && !toolsUnavailable && (
                <p className="lens-availability-empty">The application declares no audiences.</p>
            )}
            <ul className="lens-availability-audiences">
                {audiences.map(audience => (
                    <li key={audience.name} className="lens-availability-audience">
                        <span className="lens-availability-audience-name" title={audience.description || audience.name}>
                            <strong>{audience.name}</strong>
                            {audience.description && <small>{audience.description}</small>}
                        </span>
                        {offered && (
                            <SwitchButton
                                value={audienceSwitch(overrides, audience.name)}
                                options={AUDIENCE_SWITCH_OPTIONS}
                                allowed={allowed}
                                label={`Audience ${audience.name}`}
                                onChange={value => apply(previous => withAudienceSwitch(previous, audience.name, value))}
                            />
                        )}
                    </li>
                ))}
            </ul>

            <h3 className="lens-availability-heading">Modules, features and slices</h3>
            {treeNodes.length === 0 && !loading && !error && (
                <p className="lens-availability-empty">The application reports no modules, features or slices.</p>
            )}
            <Tree
                value={treeNodes}
                expandedKeys={expandedKeys}
                onToggle={event => setExpandedKeys(event.value)}
                nodeTemplate={nodeTemplate}
                className="lens-availability-tree"
            />
        </section>
    );
}
