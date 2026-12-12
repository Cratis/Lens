/**
 * The slice of the DOM the watermark touches, since the specs run without one. Each element keeps its styles with their
 * priority, its attributes, its text and its children.
 */
export interface FakeElement {
    id: string;
    textContent: string | null;
    styles: Record<string, { value: string; priority: string }>;
    attributes: Record<string, string>;
    children: FakeElement[];
    parent: FakeElement | null;
    style: { setProperty(property: string, value: string, priority?: string): void };
    setAttribute(name: string, value: string): void;
    getAttribute(name: string): string | null;
    appendChild(child: FakeElement): FakeElement;
    remove(): void;
}

export interface FakeDocument {
    documentElement: FakeElement;
    createElement(tag: string): FakeElement;
    getElementById(id: string): FakeElement | null;
}

function anElement(): FakeElement {
    const element: FakeElement = {
        id: '',
        textContent: null,
        styles: {},
        attributes: {},
        children: [],
        parent: null,
        style: { setProperty: (property, value, priority = '') => { element.styles[property] = { value, priority }; } },
        setAttribute: (name, value) => { element.attributes[name] = value; },
        getAttribute: name => element.attributes[name] ?? null,
        appendChild: child => {
            child.parent = element;
            element.children.push(child);
            return child;
        },
        remove: () => {
            if (element.parent) {
                element.parent.children = element.parent.children.filter(_ => _ !== element);
                element.parent = null;
            }
        },
    };
    return element;
}

export function aDocument(): FakeDocument {
    const documentElement = anElement();
    const find = (element: FakeElement, id: string): FakeElement | null =>
        element.id === id ? element : element.children.map(_ => find(_, id)).find(_ => _ !== null) ?? null;

    return {
        documentElement,
        createElement: () => anElement(),
        getElementById: id => find(documentElement, id),
    };
}
