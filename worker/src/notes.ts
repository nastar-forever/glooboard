import { env } from "cloudflare:workers";
import { CLASSES_SEP, Env, INTERFACE_VERSION_LATEST, MAX_COUNT, POST_RESULT } from "./_base";
import { hash_string } from "./crypt";

export interface Attachment {
    readonly type: string;
    readonly cdnurl: string;
};

export interface StickNoteData {
    readonly interface_version: number;
    title: string;
    readonly author: string;
    classes: string[];
    x: number;
    y: number;
    readonly rotation: number;
    readonly attachment?: Attachment;
};


class StickNote implements StickNoteData {
    constructor(
        public title: string,
        readonly author: string,
        public classes: string[],
        public x: number,
        public y: number,
        readonly rotation: number,
        readonly interface_version: number = INTERFACE_VERSION_LATEST
    ) {}


    static from_json(json: string): StickNote {
        const data = JSON.parse(json);

        if (
            typeof data?.title !== "string" ||
            typeof data.author !== "string" ||
            typeof data.x !== "number" ||
            typeof data.y !== "number" ||
            typeof data.rotation !== "number" ||
            !Array.isArray(data.classes) || !data.classes.every((c: unknown) => typeof c === "string")
        ) {
            throw new Error("Invalid StickNote JSON");
        }

        return new StickNote(
            data.title,
            data.author,
            data.classes,
            data.x,
            data.y,
            data.rotation,
            data.interface_version ?? INTERFACE_VERSION_LATEST
        );
    }


    to_json(): string {
        return JSON.stringify({
            interface_version: this.interface_version,
            title: this.title,
            author: this.author,
            classes: this.classes,
            x: this.x,
            y: this.y,
            rotation: this.rotation,
        } satisfies StickNoteData);
    }
}


export async function check_limit(env: Env, iphash: string) {
    const now = Date.now();

    const row = await env.DB.prepare(
        "INSERT INTO rate_limits (ip_hash, window_start, count) VALUES (?1, ?2, ?3)"
        + "ON CONFLICT (ip_hash) DO UPDATE SET"
        + "count = CASE WHEN count < ?3 THEN 1 ELSE count + 1"
        + "window_start = CASE WHEN count < ?3 THEN ?2 ELSE window_start"
        + "RETURNING count"
    ).bind(iphash, now, now - 60_000).first<{count: number}>();

    return row!.count >= MAX_COUNT; // I JUST KNEW THAT ! EXISTS IN TYPESCRIPT
}


export async function post_note(env: Env, ip: string, note: StickNoteData, limit_bypass: boolean = false): Promise<POST_RESULT> {
    const iphash = await hash_string(ip, env.CRYPT_IPHASH_SALT);
    const now = Date.now();

    if (!limit_bypass && await check_limit(env, iphash)) {
        return POST_RESULT.Rejected;
    }

    const row = await env.DB.prepare(
        "INSERT INTO notes (title, author, rotation, x, y, classes, created_at, iphash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    ).bind(
        note.title,
        note.author,
        note.rotation,
        note.x,
        note.y,
        note.classes.join(CLASSES_SEP),
        now,
        iphash
    ).run()

    if (row) {
        return POST_RESULT.Success;
    }
    return POST_RESULT.Failed;
}


export async function delete_note(env: Env, ip: string, id: number) {

}