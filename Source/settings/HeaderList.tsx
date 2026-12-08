import { useState } from 'react';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { HEADER_VARIABLES } from '../shared/headerTemplates';
import { ExtensionSettings, HeaderEntry } from '../shared/types';

interface Props {
    settings: ExtensionSettings;
    onChange: (settings: ExtensionSettings) => void;
}

function isArc(header: HeaderEntry): boolean {
    return header.source === 'arc';
}

function isOverridden(header: HeaderEntry): boolean {
    return isArc(header) && header.defaultValue !== undefined && header.value !== header.defaultValue;
}

interface RowProps {
    header: HeaderEntry;
    onValue: (value: string) => void;
    onReset: () => void;
    onRemove: () => void;
}

function HeaderRow({ header, onValue, onReset, onRemove }: RowProps) {
    const arc = isArc(header);

    return (
        <div className="option-item">
            <div className="header-entry">
                <div className="option-item-title">{header.name}</div>
                {header.description && <div className="option-item-subtitle">{header.description}</div>}
                <InputText
                    className="header-value"
                    value={header.value}
                    aria-label={`Value of ${header.name}`}
                    onChange={event => onValue(event.target.value)}
                />
            </div>
            <div className="option-item-actions">
                {arc && <Tag value="Arc" severity="info" />}
                {isOverridden(header) && <Tag value="Overridden" severity="warning" />}
                {isOverridden(header) && (
                    <Button
                        icon="pi pi-undo"
                        rounded
                        text
                        aria-label={`Reset ${header.name} to the backend's value`}
                        tooltip={`Reset to ${header.defaultValue}`}
                        tooltipOptions={{ position: 'left' }}
                        onClick={onReset}
                    />
                )}
                {!arc && <Button icon="pi pi-trash" rounded text severity="danger" aria-label={`Remove ${header.name}`} onClick={onRemove} />}
            </div>
        </div>
    );
}

export function HeaderList({ settings, onChange }: Props) {
    const [name, setName] = useState('');
    const [value, setValue] = useState('');

    const update = (headers: HeaderEntry[]) => onChange({ ...settings, headers });

    const add = () => {
        const trimmed = name.trim();
        if (trimmed.length === 0 || settings.headers.some(_ => _.name.toLowerCase() === trimmed.toLowerCase())) {
            return;
        }

        update([...settings.headers, { name: trimmed, value, description: '', source: 'custom' }]);
        setName('');
        setValue('');
    };

    const canAdd = name.trim().length > 0 && !settings.headers.some(_ => _.name.toLowerCase() === name.trim().toLowerCase());

    return (
        <div className="stack-gap">
            <div className="panel-header">
                <h3>Additional headers</h3>
            </div>

            <p className="option-item-subtitle">
                Sent with every request to the app, with the tenant and user headers.
                Tenant header: <code>{settings.tenantHeaderName || 'none (the backend does not select the tenant by a header)'}</code>
                {settings.replaceIdentityHeaders && ' · the backend supplies the identity headers'}.
            </p>

            {settings.headers.length === 0 && (
                <div className="empty-state compact">
                    <p>No additional headers.</p>
                </div>
            )}

            {settings.headers.length > 0 && (
                <div className="option-list">
                    {settings.headers.map(header => (
                        <HeaderRow
                            key={`${header.source}:${header.name}`}
                            header={header}
                            onValue={newValue => update(settings.headers.map(_ => _ === header ? { ...header, value: newValue } : _))}
                            onReset={() => update(settings.headers.map(_ => _ === header ? { ...header, value: header.defaultValue ?? header.value } : _))}
                            onRemove={() => update(settings.headers.filter(_ => _ !== header))}
                        />
                    ))}
                </div>
            )}

            <div className="option-item">
                <div className="header-entry">
                    <InputText placeholder="Header name" aria-label="New header name" value={name} onChange={event => setName(event.target.value)} />
                    <InputText placeholder="Value, for example {user.id}" aria-label="New header value" className="header-value" value={value} onChange={event => setValue(event.target.value)} />
                </div>
                <div className="option-item-actions">
                    <Button icon="pi pi-plus" rounded text aria-label="Add header" disabled={!canAdd} onClick={add} />
                </div>
            </div>

            <details>
                <summary>Variables</summary>
                <ul>
                    {HEADER_VARIABLES.map(_ => (
                        <li key={_.name}><code>{`{${_.name}}`}</code>: {_.description}</li>
                    ))}
                </ul>
                <p className="option-item-subtitle">A header whose value uses a variable Lens cannot fill (no active user, say) is left out.</p>
            </details>
        </div>
    );
}
