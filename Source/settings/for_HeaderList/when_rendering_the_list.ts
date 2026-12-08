import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'vitest';
import { settingsWith } from '../../testing/chromeStub';
import { ExtensionSettings } from '../../shared/types';
import { HeaderList } from '../HeaderList';

function render(settings: ExtensionSettings): string {
    return renderToStaticMarkup(createElement(HeaderList, { settings, onChange: () => { } }));
}

describe('when rendering without headers', () => {
    const markup = render(settingsWith());

    it('should show the empty state and the form to add one', () => {
        markup.should.contain('No additional headers.');
        markup.should.contain('aria-label="New header name"');
        markup.should.contain('aria-label="Add header"');
    });

    it('should show the tenant header and the variables', () => {
        markup.should.contain('<code>x-cratis-tenant-id</code>');
        markup.should.contain('{user.id}');
    });
});

describe('when rendering backend and custom headers', () => {
    const markup = render(settingsWith({
        headers: [
            { name: 'x-client-id', value: 'dev-{user.id}', defaultValue: '{user.id}', description: 'The Keto subject', source: 'arc' },
            { name: 'x-plain', value: '{user.id}', defaultValue: '{user.id}', description: '', source: 'arc' },
            { name: 'mine', value: 'x', description: '', source: 'custom' },
        ],
    }));

    it('should mark the overridden backend header and offer to reset it', () => {
        markup.should.contain('Overridden');
        markup.should.contain('aria-label="Reset x-client-id to the backend&#x27;s value"');
        markup.should.not.contain('aria-label="Reset x-plain');
    });

    it('should show the description', () => {
        markup.should.contain('The Keto subject');
    });

    it('should let only the custom header be removed', () => {
        markup.should.contain('aria-label="Remove mine"');
        markup.should.not.contain('aria-label="Remove x-client-id"');
    });
});

describe('when the backend does not select the tenant by a header', () => {
    it('should say so', () => {
        render(settingsWith({ tenantHeaderName: '' })).should.contain('none (the backend does not select the tenant by a header)');
    });
});
