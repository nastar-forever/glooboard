import {API_CANVAS_HEIGHT, API_CANVAS_WIDTH, API_CORS_WHITELIST, API_MAX_AUTHOR_LENGTH, API_MAX_TITLE_LENGTH, API_MIN_AUTHOR_LENGTH, API_MIN_TITLE_LENGTH, Env} from "./_base";
import { hash_string, is_past_limit } from "./crypt";
import { ActiveStickNoteData, delete_note, get_note, get_notes, PassiveStickNoteData, post_note, set_note } from "./notes";
import { Moderator } from "./mod";


const moderator = new Moderator(
    async (env, id, newval?) => {
        const note = await get_note(env, id);
        if (!note) {
            return newval ? newval : 0;
        }

        if (newval) {
            await set_note(env, id, {...note, flags_count: newval});
            return newval;
        }

        return note.flags_count;
    },

    async (env, id) => {
        await delete_note(env, id, "", true);
    }
)

function get_cors(request: Request) {
    let cors = {};
    const origin = request.headers.get("Origin");

    if (origin && API_CORS_WHITELIST.has(origin)) {
        cors = {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Vary": "Origin"
        };
    }

    return cors;
}

function resp(data: unknown, request: Request, status = 200): Response {
    const cors = get_cors(request);
    const origin = request.headers.get("Origin");

    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json",
            ...cors
        }
    })
}

function ib(val: number, min: number, max: number) {
    return val >= min && val <= max;
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        const ip = request.headers.get("CF-Connecting-IP");

        // idk what's this but sounds important enough
        if (request.method === "OPTIONS") {
            return new Response(null, {status: 204, headers: get_cors(request)})
        }
        
        
        if (!ip) return resp({error: "Bad Request!"}, request, 400);
        const iphash = await hash_string(ip, env.CRYPT_IPHASH_SALT);
        if (await is_past_limit(env, iphash)) {
            return resp({error: "Too many requests!"}, request, 429);
        }


        if (request.method === "GET") {
            if (url.pathname === "/notes/get") {
                const since = Number(url.searchParams.get("since") ?? 0);
                const notes = await get_notes(env, Number.isFinite(since) ? since : 0);

                return resp(notes, request, 200);
            }
        
        } else if (request.method === "POST") {
            if (url.pathname === "/notes/post") {
                let body: ActiveStickNoteData;

                try {
                    body = await request.json();
                } catch {
                    return resp({error: "Invalid JSON!"}, request, 400);
                }

                if (
                    typeof body.title !== "string" || !ib(body.title.length, API_MIN_TITLE_LENGTH, API_MAX_TITLE_LENGTH) || 
                    typeof body.author !== "string" || !ib(body.author.length, API_MIN_AUTHOR_LENGTH, API_MAX_AUTHOR_LENGTH) ||
                    typeof body.x !== "number" || !ib(body.x, 0, API_CANVAS_WIDTH) ||
                    typeof body.y !== "number" || !ib(body.y, 0, API_CANVAS_HEIGHT) ||
                    typeof body.rotation !== "number" ||
                    !Array.isArray(body.classes) || !body.classes.every((c: unknown) => typeof c === "string")
                ) {
                    return resp({error: "Invalid body"}, request, 422);
                }

                const appropriate = await moderator.audit(env, body.title) && await moderator.audit(env, body.author);
                if (!appropriate) return resp({error: "Blocked by the filter"}, request, 403); // 403 = forbidden
                
                const passive = await post_note(env, iphash, body);

                if (!passive) return resp({error: "Whoops, sorry!"}, request, 500);
                return resp(passive, request, 200);
            }
        }

        return resp({error: "Not found"}, request, 404);
    }
};