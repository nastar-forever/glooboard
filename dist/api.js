import { choice, rand_int } from "./helpers.js";
;
export const INTERFACE_VERSION_LATEST = 0;
export const TIMEOUT_MS = 10_000;
export const SYNC_INTERVAL_MS = 15_000;
export const SERVER_URL = "https://glooboard-api.dzms-cuy.workers.dev";
export const ALLOWED_NOTE_CLASSES = [
    "variant-a", "variant-b"
];
const allowed_set = new Set(ALLOWED_NOTE_CLASSES);
export function sanitize_classes(classes) {
    return [...new Set(classes)].filter((c) => allowed_set.has(c));
}
export function async_delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
export function blank_sticknote() {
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
function to_passive(raw) {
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
export async function get_board(sincetime = 0, controller) {
    const res = await fetch(`${SERVER_URL}/notes/get?since=${sincetime}`, {
        signal: controller?.signal
    });
    if (!res.ok) {
        throw new Error(`get_board failed: ${res.status}`);
    }
    const raw = await res.json();
    return raw.map(to_passive);
}
export async function post(sticknote, controller) {
    let res;
    try {
        res = await fetch(`${SERVER_URL}/notes/post`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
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
        });
    }
    catch (err) {
        console.error(err);
        return 1 /* POST_RESULT.Failed */;
    }
    if (res.ok) {
        return 0 /* POST_RESULT.Success */;
    }
    // 400 (bad fields)
    // 422 (blocked by filters1)
    if (res.status === 400 || res.status === 422) {
        return 2 /* POST_RESULT.Rejected */;
    }
    return 1 /* POST_RESULT.Failed */;
}
async function flag_request(path, id) {
    let res;
    try {
        res = await fetch(`${SERVER_URL}/notes/${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: Number(id) })
        });
    }
    catch (err) {
        console.error(err);
        return 4 /* FLAG_RESULT.Failed */;
    }
    if (res.ok) {
        const body = await res.json().catch(() => null);
        return body?.taken_down ? 1 /* FLAG_RESULT.TakenDown */ : 0 /* FLAG_RESULT.Done */;
    }
    if (res.status === 403)
        return 2 /* FLAG_RESULT.Unchanged */; // duplicate report
    if (res.status === 422)
        return path === "flag" ? 3 /* FLAG_RESULT.Gone */ : 2 /* FLAG_RESULT.Unchanged */;
    return 4 /* FLAG_RESULT.Failed */;
}
export const flag = (id) => flag_request("flag", id);
export const deflag = (id) => flag_request("deflag", id);
