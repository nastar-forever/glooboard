import {API_CORS_WHITELIST, Env} from "./_base";
import { hash_string, is_past_limit } from "./crypt";
import { Schema_ActiveStickNoteData, delete_note, get_note, get_notes, post_note, set_note } from "./notes";
import { Moderator, Schema_FlagRequest } from "./mod";
import { ZodType } from "zod";


const moderator = new Moderator(
    async (env, iphash, id, newval?) => {
        const note = await get_note(env, id);
        if (!note) {
            return newval ? newval : [];
        }

        if (newval) {
            await set_note(env, iphash, id, {...note, down_flags: newval});
            return newval;
        }

        return note.down_flags;
    },

    async (env, _, id) => {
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

    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json",
            ...cors
        }
    })
}

async function bodcheck<T extends ZodType>(req: Request, schema: T) {
    try {
        const result = schema.safeParse(await req.json());
        return result.success ? result.data : null;
    } catch {
        return null;
    }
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
                const data = await bodcheck(request, Schema_ActiveStickNoteData);

                if (data === null) {
                    return resp({error: "Bad Request!"}, request, 400);
                }

                const appropriate = await moderator.is_appropriate(env, data.title, data.author);

                if (appropriate === null) {
                    console.error("Moderator can't be reached")
                    return resp({error: "Whoops, sorry!"}, request, 500);
                };

                if (!appropriate) return resp({error: "Blocked by the filter"}, request, 403); // 403 = forbidden
                
                const passive = await post_note(env, iphash, data);

                if (!passive) {
                    console.error("Database can't be reached");
                    return resp({error: "Whoops, sorry!"}, request, 500)
                };

                return resp(passive, request, 200);
            }


            if (url.pathname === "/notes/flag") {
                const data = await bodcheck(request, Schema_FlagRequest);

                if (data === null) {
                    return resp({error: "Bad Request!"}, request, 400);
                }

                const note = await get_note(env, data.id);

                if (!note) {
                    return resp({error: "Unprocessable Content", details: {field: "id", message: "ID not found"}}, request, 422);
                }

                const audres = await moderator.is_appropriate(env, note.title, note.author);

                if (audres === false) {
                    await delete_note(env, data.id, "", true);

                } else {
                    const res = await moderator.flag(env, data.id, iphash);
                    if (!res) return resp({error: "Forbidden, Duplicate report"}, request, 403)
                }
                return resp("OK", request, 200);
            }
        }

        return resp({error: "Not found"}, request, 404);
    }
};