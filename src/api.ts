import {choice, rand_int} from "./helpers.js"

export interface Attachment {
    readonly type: string;
    readonly cdnurl: string;
};

export interface StickNoteData {
    readonly interface_version: number;
    readonly id: number,
    title: string;
    readonly author: string;
    classes: string[];
    x: number;
    y: number;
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

export const ALLOWED_NOTE_CLASSES = [
    "variant-a", "variant-b"
] as const;
export type AllowedNoteClass = typeof ALLOWED_NOTE_CLASSES[number];
const allowed_set: ReadonlySet<string> = new Set(ALLOWED_NOTE_CLASSES);


export function sanitize_classes(classes: string[]): AllowedNoteClass[] {
    return [...new Set(classes)].filter((c): c is AllowedNoteClass => allowed_set.has(c));
}


export function async_delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function reserve_sticknote(): StickNoteData {
    return {
        interface_version: INTERFACE_VERSION_LATEST,
        id: 2**53,
        title: "Lorem ipsum",
        author: "@anonymous",
        x: 0,
        y: 0,
        rotation: rand_int(-15, 15),
        classes: [`variant-${choice(["a", "b"])}`]
    };
}

export function get_board(sincetime?: number): StickNoteData[] {
    return [reserve_sticknote()];
}

export async function post(sticknote: StickNoteData, controller: AbortController): Promise<POST_RESULT> {
    // MOCK TEST GROUND
    await async_delay(500); // Simulate load
    return POST_RESULT.Success;
}