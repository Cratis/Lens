import { useState } from 'react';
import { Dropdown } from 'primereact/dropdown';
import { Message } from 'primereact/message';
import { describeRefusal } from '../arc/refusals';
import { ArcConnection, switchRehearsal } from '../shared/arcConnection';
import { ExtensionSettings } from '../shared/types';
import { RehearsalOption, rehearsalOptions } from './rehearsalOptions';

interface Props {
    settings: ExtensionSettings | null;
    onChange: (settings: ExtensionSettings) => void;
    connection: ArcConnection | null;
}

const PRODUCTION = '';

// A rehearsal the caller cannot select is listed with why, so the user knows whom to ask.
function RehearsalItem(option: RehearsalOption) {
    return (
        <span className="rehearsal-option" title={option.title}>
            <span>{option.label}</span>
            {option.reason && <small className="context-reason">{option.reason}</small>}
        </span>
    );
}

export function ContextView({ settings, onChange, connection }: Props) {
    const [switching, setSwitching] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!settings) {
        return <div className="loading">Loading context...</div>;
    }

    const activeUser = settings.users.find(_ => _.id === settings.activeUserId);
    const activeTenant = settings.tenants.find(_ => _.id === settings.activeTenantId);
    const status = connection?.status;
    // Without a connection nothing is known about the host, and Lens keeps working as it always has.
    const userSelectable = status?.user.selectable ?? true;
    const tenantSelectable = status?.tenant.selectable ?? true;
    const currentRehearsal = status?.currentRehearsal ?? null;
    const options = connection ? rehearsalOptions(connection.status, connection.rehearsals) : [];

    const selectRehearsal = async (rehearsal: string | null) => {
        if (!connection || rehearsal === currentRehearsal) {
            return;
        }

        setSwitching(true);
        setError(null);
        try {
            const updated = await switchRehearsal(connection, settings, rehearsal);
            if (updated !== settings) {
                onChange(updated);
            }
        } catch (switchError) {
            setError(switchError instanceof Error ? switchError.message : String(switchError));
        } finally {
            setSwitching(false);
        }
    };

    return (
        <div className="stack-gap page-layout">
            <section className="feature-card">
                <div className="form-grid two-col">
                    {userSelectable ? (
                        <div className="field-block">
                            <label htmlFor="active-user">Active user</label>
                            <Dropdown
                                id="active-user"
                                value={settings.activeUserId}
                                options={settings.users.map(user => ({
                                    label: `${user.displayName || user.name}${user.source === 'arc' ? ' (Arc)' : ''}`,
                                    value: user.id,
                                }))}
                                showClear
                                placeholder="No active user"
                                onChange={event => onChange({ ...settings, activeUserId: (event.value as string | null) ?? '' })}
                            />
                        </div>
                    ) : (
                        <div className="field-block">
                            <label>User</label>
                            <small className="context-reason">{status?.user.reason}</small>
                        </div>
                    )}

                    <div className="field-block">
                        <label htmlFor="active-tenant">Active tenant</label>
                        <Dropdown
                            id="active-tenant"
                            value={settings.activeTenantId}
                            options={settings.tenants.map(tenant => ({
                                label: `${tenant.name}${tenant.source === 'arc' ? ' (Arc)' : ''}`,
                                value: tenant.id,
                            }))}
                            showClear
                            disabled={!tenantSelectable}
                            placeholder="No active tenant"
                            onChange={event => onChange({ ...settings, activeTenantId: (event.value as string | null) ?? '' })}
                        />
                        {!tenantSelectable && <small className="context-reason">{status?.tenant.reason}</small>}
                    </div>

                    {connection && (
                        <div className="field-block">
                            <label htmlFor="active-rehearsal">Rehearsal</label>
                            <Dropdown
                                id="active-rehearsal"
                                value={currentRehearsal ?? PRODUCTION}
                                options={options}
                                optionDisabled="disabled"
                                itemTemplate={RehearsalItem}
                                disabled={switching || options.length < 2}
                                placeholder="Production"
                                onChange={event => void selectRehearsal((event.value as string) || null)}
                            />
                            {connection.status.rehearsalRefusal && currentRehearsal && (
                                <small className="context-reason">
                                    {`${currentRehearsal}: ${describeRefusal(connection.status.rehearsalRefusal)}`}
                                </small>
                            )}
                            {!connection.status.rehearsal.selectable && (
                                <small className="context-reason">{connection.status.rehearsal.reason}</small>
                            )}
                            {connection.rehearsalsError && <small className="context-reason">{connection.rehearsalsError}</small>}
                        </div>
                    )}
                </div>
                {error && <Message severity="error" text={error} />}
            </section>

            <section className="feature-card fill-widget">
                <div className="context-grid">
                    <div>
                        <div className="context-label">User</div>
                        {userSelectable ? (
                            <>
                                <div className="context-value">{activeUser?.displayName || activeUser?.name || 'Not selected'}</div>
                                <div className="context-subvalue">{activeUser?.name || 'No user selected'}</div>
                            </>
                        ) : (
                            <>
                                <div className="context-value">As signed in</div>
                                <div className="context-subvalue">Not switched by Lens</div>
                            </>
                        )}
                    </div>
                    <div>
                        <div className="context-label">Tenant</div>
                        <div className="context-value">{activeTenant?.name || 'Not selected'}</div>
                        <div className="context-subvalue">{activeTenant?.id || 'No tenant selected'}</div>
                    </div>
                    {connection && (
                        <div>
                            <div className="context-label">Rehearsal</div>
                            <div className="context-value">{currentRehearsal ?? 'Production'}</div>
                            <div className="context-subvalue">{connection.status.behindProxy ? 'Behind AuthProxy' : 'Arc reached directly'}</div>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}
