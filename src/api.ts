import {choice, rand_int} from "./helpers.js"

export interface Attachment {
    readonly type: string;
    readonly cdnurl: string;
};

export interface StickNoteData {
    readonly interface_version: number;
    readonly title: string;
    readonly author: string;
    classes: string[];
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

export function async_delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function blank_sticknote(): StickNoteData {
    return {
        interface_version: INTERFACE_VERSION_LATEST,
        title: "Lorem ipsum",
        author: "@anonymous",
        rotation: rand_int(-15, 15),
        classes: [`variant-${choice(["a", "b"])}`]
    };
}

export function get_board(sincetime?: number): StickNoteData[] {
    return [blank_sticknote()];
}

export async function post(sticknote: StickNoteData, controller: AbortController): Promise<POST_RESULT> {
    // MOCK TEST GROUND
    await async_delay(500); // Simulate load
    return rand_int(1, 3) == 3 ? POST_RESULT.Rejected : POST_RESULT.Success;
}