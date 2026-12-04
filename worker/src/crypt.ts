import { API_MAX_RPM, Env } from "./_base";

export function generate_string_salt(bytes: number = 32): string {
    const random = crypto.getRandomValues(new Uint8Array(bytes));
    return [...random].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hash_string(content: string, salt?: string): Promise<string> {
    if (!salt) {
        salt = generate_string_salt();
    }

    const data = new TextEncoder().encode(salt + content);
    const digest = await crypto.subtle.digest("SHA-256", data);

    return [... new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function is_past_limit(env: Env, iphash: string) {
    const now = Date.now();

    const row = await env.DB.prepare(
        "INSERT INTO rate_limits (iphash, window_start, count) VALUES (?1, ?2, 1)"
        + " ON CONFLICT (iphash) DO UPDATE SET"
        + " count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,"
        + " window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END"
        + " RETURNING count"
    ).bind(iphash, now, now - 60_000).first<{count: number}>();

    return row!.count >= API_MAX_RPM;
}