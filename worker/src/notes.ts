import { MULTIITEM_SEP, Env, API_INTERFACE_VERSION_LATEST, POST_RESULT, API_MAX_NOTES_RETURN } from "./_base";
import { hash_string, is_past_limit } from "./crypt";

export interface PassiveStickNoteData {
    readonly interface_version: number;
    readonly id: string;
    readonly title: string;
    readonly author: string;
    readonly classes: string[];
    readonly x: number;
    readonly y: number;
    readonly rotation: number;
    readonly flags_count: number;
};

export interface ActiveStickNoteData { // Hot
    readonly interface_version: number;
    title: string;
    readonly author: string;
    classes: string[];
    x: number;
    y: number;
    readonly rotation: number;
};


interface NoteRow {
    readonly id: string;
    readonly title: string;
    readonly author: string;
    readonly classes: string;
    readonly x: number;
    readonly y: number;
    readonly rotation: number;
    readonly flags_count: number;
    readonly created_at: number;
}


// class StickNote implements PassiveStickNoteData {
//     constructor(
//         public title: string,
//         readonly author: string,
//         public classes: string[],
//         public x: number,
//         public y: number,
//         readonly rotation: number,
//         readonly interface_version: number = API_INTERFACE_VERSION_LATEST
//     ) {}


//     static from_json(json: string): StickNote {
//         const data = JSON.parse(json);

//         if (
//             typeof data?.title !== "string" ||
//             typeof data.author !== "string" ||
//             typeof data.x !== "number" ||
//             typeof data.y !== "number" ||
//             typeof data.rotation !== "number" ||
//             !Array.isArray(data.classes) || !data.classes.every((c: unknown) => typeof c === "string")
//         ) {
//             throw new Error("Invalid StickNote JSON");
//         }

//         return new StickNote(
//             data.title,
//             data.author,
//             data.classes,
//             data.x,
//             data.y,
//             data.rotation,
//             data.interface_version ?? API_INTERFACE_VERSION_LATEST
//         );
//     }


//     to_json(): string {
//         return JSON.stringify({
//             interface_version: this.interface_version,
//             title: this.title,
//             author: this.author,
//             classes: this.classes,
//             x: this.x,
//             y: this.y,
//             rotation: this.rotation,
//         } satisfies PassiveStickNoteData);
//     }
// }


export async function post_note(env: Env, iphash: string, note: ActiveStickNoteData): Promise<PassiveStickNoteData|null> {
    const now = Date.now();

    const result = await env.DB.prepare(
        "INSERT INTO notes (title, author, rotation, x, y, classes, created_at, iphash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    ).bind(
        note.title,
        note.author,
        note.rotation,
        note.x,
        note.y,
        note.classes.join(MULTIITEM_SEP),
        now,
        iphash
    ).run()

    if (!result.success) {
        return null;
    }

    return {
        ...note,
        flags_count: 0,
        id: String(result.meta.last_row_id),
    };
}


export async function delete_note(env: Env, id: number, ip: string = "", auth_bypass = false): Promise<Boolean> {
    if (!auth_bypass) {
        const iphash = hash_string(ip, env.CRYPT_IPHASH_SALT);
        const row = await env.DB.prepare(
            "DELETE FROM notes WHERE iphash = ?1 AND id = ?2"
        ).bind(iphash, id).first();
        return !!row;

    } else {
        const row = await env.DB.prepare(
            "DELETE FROM notes WHERE id = ?"
        ).bind(id).first()

        return !!row;
    }
}


export async function get_note(env: Env, id: number): Promise<PassiveStickNoteData|null> {
    const row = await env.DB.prepare("SELECT * FROM notes WHERE id = ?").bind(id).first<PassiveStickNoteData>();
    return row;
}

export async function set_note(env: Env, id: number, note: PassiveStickNoteData): Promise<void> {
    await env.DB.prepare(
        "INSER OR REPLACE INTO notes (id, title, author, rotation, x, y, classes, flags_count)"
        + " VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    ).bind(
        id,
        note.title, note.author,
        note.rotation, note.x, note.y,
        note.classes,
        note.flags_count
    ).run();
}


export async function get_notes(env: Env, since: number = 0): Promise<PassiveStickNoteData[]> {
    const rows = await env.DB.prepare(
        "SELECT id, title, author, classes, x, y, rotation, flags_count, created_at FROM notes"
        + "WHERE created_at > ?1 ORDER BY created_at ASC LIMIT ?2"
    ).bind(since, API_MAX_NOTES_RETURN).all<NoteRow>();

    return rows.results.map((row) => ({
        ...row,
        interface_version: API_INTERFACE_VERSION_LATEST,
        classes: JSON.parse(row.classes) as string[]
    }))
}