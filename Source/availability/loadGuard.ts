/**
 * Orders the model loads of the Availability view. Each settings save can start a refresh, and refreshes can finish in
 * any order, so a load only counts while no later one has started. A load that began before a local edit must not
 * replace the overrides, or the next edit would be built on a model that lost the edit.
 */
export interface LoadTicket {
    /** False once a later load has started: the response is obsolete and must be ignored. */
    isCurrent(): boolean;
    /** True when the user changed the overrides after this load started. */
    editedSince(): boolean;
}

export interface LoadGuard {
    begin(): LoadTicket;
    noteEdit(): void;
}

export function createLoadGuard(): LoadGuard {
    let generation = 0;
    let edits = 0;

    return {
        begin() {
            const mine = ++generation;
            const editsAtStart = edits;
            return {
                isCurrent: () => mine === generation,
                editedSince: () => edits !== editsAtStart,
            };
        },
        noteEdit() {
            edits++;
        },
    };
}
