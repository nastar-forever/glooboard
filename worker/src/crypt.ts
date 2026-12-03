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