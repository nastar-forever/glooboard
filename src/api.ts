export interface Attachment {
    readonly type: string;
    readonly cdnurl: string;
};

export interface StickNoteData {
    readonly interface_version: number;
    readonly title: string;
    readonly author: string;
    readonly styles: string[];
    readonly attachment?: Attachment;
};

export const INTERFACE_VERSION_LATEST = 0;

function _unimplemented(): StickNoteData {
    return {
        "interface_version": INTERFACE_VERSION_LATEST,
        "title": "Lorem ipsum",
        "author": "devs",
        "styles": []
    };
}

export function get_board(sincetime?: number): StickNoteData[] {
    return [_unimplemented()];
}

export function upload(sticknote: StickNoteData): boolean {
    return true;
}