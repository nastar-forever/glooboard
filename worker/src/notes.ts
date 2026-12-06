import { MULTIITEM_SEP, Env, API_INTERFACE_VERSION_LATEST, ib, API_MAX_NOTES_RETURN, API_MIN_TITLE_LENGTH, API_MAX_TITLE_LENGTH, API_MIN_AUTHOR_LENGTH, API_MAX_AUTHOR_LENGTH, API_CANVAS_HEIGHT, API_CANVAS_WIDTH, API_ALLOWED_CLASSES } from "./_base";
import { z } from "zod";

export const Schema_ActiveStickNoteData = z.object({
    interface_version: z.number().min(0).max(API_INTERFACE_VERSION_LATEST),
    title: z.string().min(API_MIN_TITLE_LENGTH).max(API_MAX_TITLE_LENGTH),
    author: z.string().min(API_MIN_AUTHOR_LENGTH).max(API_MAX_AUTHOR_LENGTH),
    classes: z.array(z.string()),
    x: z.number().min(0).max(API_CANVAS_WIDTH),
    y: z.number().min(0).max(API_CANVAS_HEIGHT),
    rotation: z.number(),
})

export type ActiveStickNoteData = z.infer<typeof Schema_ActiveStickNoteData>;

export const Schema_PassiveStickNoteData = Schema_ActiveStickNoteData.extend({
    id: z.string(),
    down_flags: z.array(z.string()),
    created_at: z.number()
})

export type PassiveStickNoteData = z.infer<typeof Schema_PassiveStickNoteData>

interface NoteRow {
    readonly id: string;
    readonly title: string;
    readonly author: string;
    readonly classes: string;
    readonly x: number;
    readonly y: number;
    readonly rotation: number;
    readonly down_flags: string;
    readonly created_at: number;
}



function allowed_for(version: number): ReadonlySet<string> | null {
    // Number.isInteger blocks runtime junk like "length", which would index the array itself
    if (!Number.isInteger(version)) return null;
    const list = API_ALLOWED_CLASSES[version];
    return list ? new Set(list) : null;
}

// export function validate_active_note(note: ActiveStickNoteData) {
//     const allowed = allowed_for(note.interface_version);
//     return (
//         allowed !== null &&
//         typeof note.title === "string" && ib(note.title.length, API_MIN_TITLE_LENGTH, API_MAX_TITLE_LENGTH) &&
//         typeof note.author === "string" && ib(note.author.length, API_MIN_AUTHOR_LENGTH, API_MAX_AUTHOR_LENGTH) &&
//         typeof note.x === "number" && ib(note.x, 0, API_CANVAS_WIDTH) &&
//         typeof note.y === "number" && ib(note.y, 0, API_CANVAS_HEIGHT) &&
//         typeof note.rotation === "number" &&
//         Array.isArray(note.classes) && note.classes.every((c) => typeof c === "string" && allowed.has(c))
//     );
// }


export function list_to_db(list: string[]) {
    return JSON.stringify([...new Set(list)]);
}

export function db_to_list(str: string) {
    try {
        const v = JSON.parse(str);
        return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
    } catch {
        return [];
    }
}

export function classes_to_db(classes: string[], version: number): string {
    const allowed = allowed_for(version);
    if (!allowed) throw new Error(`Unknown interface_version: ${version}`);
    return JSON.stringify([...new Set(classes)].filter((c) => allowed.has(c)));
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
        down_flags: [],
        id: String(result.meta.last_row_id),
        created_at: now
    };
}


export async function delete_note(env: Env, id: number, iphash: string = "", auth_bypass = false): Promise<Boolean> {
    let row: D1Result;

    if (!auth_bypass) {
        row = await env.DB.prepare(
            "DELETE FROM notes WHERE iphash = ?1 AND id = ?2"
        ).bind(iphash, id).run();

    } else {
        row = await env.DB.prepare(
            "DELETE FROM notes WHERE id = ?"
        ).bind(id).run()
    }

    console.log(row.meta.changes);
    return row.meta.changes > 0;
}


export async function get_note(env: Env, id: number): Promise<PassiveStickNoteData|null> {
    const row = await env.DB.prepare(
        "SELECT id, title, author, classes, x, y, rotation, down_flags, created_at FROM notes WHERE id = ?"
    ).bind(id).first<NoteRow>();
    
    return row ? {
        ...row,
        interface_version: API_INTERFACE_VERSION_LATEST,
        classes: row.classes.split(MULTIITEM_SEP),
        down_flags: db_to_list(row.down_flags)
    } : null;
}

export async function set_note(env: Env, iphash: string, id: number, note: PassiveStickNoteData): Promise<void> {
    await env.DB.prepare(
        "INSERT INTO notes (id, title, author, rotation, x, y, classes, down_flags, created_at, iphash)"
        + " VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"
        + " ON CONFLICT (id) DO UPDATE"
        + " SET title = EXCLUDED.title"
        + ", author = EXCLUDED.author"
        + ", rotation = EXCLUDED.rotation"
        + ", x = EXCLUDED.x"
        + ", y = EXCLUDED.y"
        + ", classes = EXCLUDED.classes"
        + ", down_flags = EXCLUDED.down_flags"
    ).bind(
        id,
        note.title, note.author,
        note.rotation, note.x, note.y,
        classes_to_db(note.classes, note.interface_version),
        list_to_db(note.down_flags),
        Date.now(),
        iphash
    ).run();
}


export async function get_notes(env: Env, since: number = 0): Promise<PassiveStickNoteData[]> {
    const rows = await env.DB.prepare(
        "SELECT id, title, author, classes, x, y, rotation, down_flags, created_at FROM notes"
        + " WHERE created_at > ?1 ORDER BY created_at ASC LIMIT ?2"
    ).bind(since, API_MAX_NOTES_RETURN).all<NoteRow>();

    return rows.results.map((row) => ({
        ...row,
        interface_version: API_INTERFACE_VERSION_LATEST,
        classes: row.classes.split(MULTIITEM_SEP),
        down_flags: db_to_list(row.down_flags)
    }))
}