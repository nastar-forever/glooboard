export interface Env {
    DB: D1Database;

    // env variables
    CRYPT_IPHASH_SALT: string;
    API_OPENROUTER_FILTATRON: string;
}

export const API_MAX_NOTES_RETURN = 500;
export const API_MAX_RPM = 20; // per minute
export const API_INTERFACE_VERSION_LATEST = 0;

export const MULTIITEM_SEP = ";";

export const MOD_SERVER_URL = "https://ai.hackclub.com/proxy/v1/jev/systemone"
export const MOD_FLAGS_TRESHOLD = 3;

export const enum POST_RESULT {
    Success,
    Rejected,
    Failed
}

export const ALLOWED_CLASSES = [
    ["variant-a", "variant-b"]
]