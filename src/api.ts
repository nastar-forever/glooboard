import {choice, rand_int} from "./helpers.js"

export interface ActiveStickNoteData {
    readonly interface_version: number;
    title: string;
    readonly author: string;
    classes: string[];
    x: number;
    y: number;
    readonly rotation: number;
};

export interface PassiveStickNoteData extends ActiveStickNoteData {
    readonly id: string;
    readonly down_flags: string[];
    readonly created_at: number;
}

export const INTERFACE_VERSION_LATEST = 0;
export const TIMEOUT_MS = 10_000;
export const SYNC_INTERVAL_MS = 15_000;
export const SERVER_URL = "https://glooboard-api.dzms-cuy.workers.dev";

export const enum POST_RESULT {
    Success,
    Failed, // Failed to contact the server (the website may "place" the note locally)
    Rejected // Rejected by the server
}

export const enum FLAG_RESULT {
    Done,
    TakenDown,
    Unchanged, // Server state already matched what we asked for
    Gone, // Note no longer exists
    Failed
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

export function blank_sticknote(): ActiveStickNoteData {
    return {
        interface_version: INTERFACE_VERSION_LATEST,
        title: "Lorem ipsum",
        author: "@anonymous",
        x: 0,
        y: 0,
        rotation: rand_int(-15, 15),
        classes: [`variant-${choice(["a", "b"])}`]
    };
}


function to_passive(raw: any): PassiveStickNoteData {
    return {
        interface_version: raw.interface_version,
        id: String(raw.id),
        title: raw.title,
        author: raw.author,
        classes: sanitize_classes(raw.classes),
        x: raw.x,
        y: raw.y,
        rotation: raw.rotation,
        down_flags: raw.down_flags,
        created_at: raw.created_at
    };
}


export async function get_board(sincetime: number = 0, controller?: AbortController): Promise<PassiveStickNoteData[]> {
    const res = await fetch(`${SERVER_URL}/notes/get?since=${sincetime}`, {
        signal: controller?.signal
    });

    if (!res.ok) {
        throw new Error(`get_board failed: ${res.status}`);
    }

    const raw: any[] = await res.json();
    return raw.map(to_passive);
}

export async function post(sticknote: ActiveStickNoteData, controller: AbortController): Promise<POST_RESULT> {
    let res: Response;

    try {
        res = await fetch(`${SERVER_URL}/notes/post`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            signal: controller.signal,
            body: JSON.stringify({
                interface_version: sticknote.interface_version,
                title: sticknote.title,
                author: sticknote.author,
                classes: sticknote.classes,
                x: sticknote.x,
                y: sticknote.y,
                rotation: sticknote.rotation
            })
        })

    } catch (err) {
        console.error(err);
        return POST_RESULT.Failed;
    }

    if (res.ok) {
        return POST_RESULT.Success;
    }

    // 400 (bad fields)
    // 422 (blocked by filters1)
    if (res.status === 400 || res.status === 422) {
        return POST_RESULT.Rejected;
    }

    return POST_RESULT.Failed;
}


async function flag_request(path: "flag" | "deflag", id: string): Promise<FLAG_RESULT> {
    let res: Response;

    try {
        res = await fetch(`${SERVER_URL}/notes/${path}`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({id: Number(id)})
        });
    } catch (err) {
        console.error(err);
        return FLAG_RESULT.Failed;
    }

    if (res.ok) {
        const body = await res.json().catch(() => null);
        return body?.taken_down ? FLAG_RESULT.TakenDown : FLAG_RESULT.Done;
    }

    if (res.status === 403) return FLAG_RESULT.Unchanged; // duplicate report
    if (res.status === 422) return path === "flag" ? FLAG_RESULT.Gone : FLAG_RESULT.Unchanged;

    return FLAG_RESULT.Failed;
}

export const flag = (id: string) => flag_request("flag", id);
export const deflag = (id: string) => flag_request("deflag", id);