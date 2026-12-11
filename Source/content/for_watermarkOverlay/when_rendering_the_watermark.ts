import { beforeEach, describe, it } from 'vitest';
import { aDocument, FakeDocument, FakeElement } from '../../testing/fakeDocument';
import { renderWatermark, WATERMARK_ID } from '../watermarkOverlay';

function render(document: FakeDocument, rehearsal: string | null): void {
    renderWatermark(document as unknown as Document, rehearsal);
}

function everyElement(element: FakeElement): FakeElement[] {
    return [element, ...element.children.flatMap(everyElement)];
}

describe('when rendering the watermark in a rehearsal', () => {
    let document: FakeDocument;
    let overlay: FakeElement;

    beforeEach(() => {
        document = aDocument();
        render(document, 'Staging');
        overlay = document.getElementById(WATERMARK_ID)!;
    });

    it('should cover the page from the root element', () => overlay.parent!.should.equal(document.documentElement));
    it('should stay over the page as it scrolls', () => overlay.styles.position.value.should.equal('fixed'));
    it('should let every click and selection through, whatever the page styles', () =>
        everyElement(overlay).every(_ => _.styles['pointer-events']?.value === 'none' && _.styles['pointer-events'].priority === 'important').should.be.true);
    it('should name the rehearsal', () => overlay.children.map(_ => _.textContent).should.deep.equal(['REHEARSAL · Staging', 'REHEARSAL · Staging']));
    it('should be semi-transparent', () => overlay.children[0].styles.color.value.should.match(/rgba\(.*, 0\.\d+\)/));
    it('should tell assistive technology which rehearsal it is', () => overlay.attributes['aria-label'].should.equal('REHEARSAL · Staging'));
});

describe('when switching to another rehearsal', () => {
    let document: FakeDocument;

    beforeEach(() => {
        document = aDocument();
        render(document, 'Staging');
        render(document, 'Demo');
    });

    it('should show only one watermark', () => document.documentElement.children.length.should.equal(1));
    it('should name the new rehearsal', () => document.getElementById(WATERMARK_ID)!.attributes['data-rehearsal'].should.equal('Demo'));
});

describe('when going back to production', () => {
    let document: FakeDocument;

    beforeEach(() => {
        document = aDocument();
        render(document, 'Staging');
        render(document, null);
    });

    it('should remove the watermark', () => (document.getElementById(WATERMARK_ID) === null).should.be.true);
});
