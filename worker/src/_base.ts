export interface Env {
    DB: D1Database;

    // env variables
    CRYPT_IPHASH_SALT: string;
}

export const MAX_COUNT = 20; // per minute
export const INTERFACE_VERSION_LATEST = 0;
export const CLASSES_SEP = ";";

export const enum POST_RESULT {
    Success,
    Rejected,
    Failed
}

export const ALLOWED_CLASSES = [
    ["variant-a", "variant-b"]
]