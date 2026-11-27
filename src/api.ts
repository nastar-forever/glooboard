export interface Attachment {
    readonly type: string;
    readonly cdnurl: string;
};

export interface StickNoteData {
    readonly interface_version: number;
    readonly title: string;
    readonly author: string;
    readonly styles: string[];
    readonly rotation: number;
    readonly attachment?: Attachment;
};

export const INTERFACE_VERSION_LATEST = 0;
export const TIMEOUT_MS = 10_000;
export const enum POST_RESULT {
    Success,
    Failed, // Failed to contact the server (the website may "place" the note locally)
    Rejected // Rejected by the server
}

export function blank_sticknote(): StickNoteData {
    return {
        interface_version: INTERFACE_VERSION_LATEST,
        title: "Lorem ipsum",
        author: "devs",
        rotation: 0,
        styles: []
    };
}

export function get_board(sincetime?: number): StickNoteData[] {
    return [blank_sticknote()];
}

export async function post(sticknote: StickNoteData, controller: AbortController): Promise<POST_RESULT> {
    return POST_RESULT.Success;
}