export interface Env {
    DB: D1Database;

    // env variables
    CRYPT_IPHASH_SALT: string;
    API_OPENROUTER_FILTATRON: string;
}

export const API_INTERFACE_VERSION_LATEST = 0;

export const API_MAX_TITLE_LENGTH = 37;
export const API_MIN_TITLE_LENGTH  = 0;
export const API_MAX_AUTHOR_LENGTH = 20;
export const API_MIN_AUTHOR_LENGTH = 3;
export const API_CANVAS_WIDTH = 1080;
export const API_CANVAS_HEIGHT = 472.5;

export const API_MAX_NOTES_RETURN = 500;
export const API_MAX_RPM = 20; // per minute

export const API_CORS_WHITELIST = new Set([
    "https://nastar-forever.github.io"
])

export const MULTIITEM_SEP = ";";

export const MOD_SERVER_URL = "https://ai.hackclub.com/proxy/v1/jev/systemone"
export const MOD_FLAGS_TRESHOLD = 3;

export const enum POST_RESULT {
    Success,
    Rejected,
    Failed
}

export const API_ALLOWED_CLASSES = [
    new Set(["variant-a", "variant-b"])
]

export function ib(val: number, min: number, max: number) {
    return val >= min && val <= max;
}