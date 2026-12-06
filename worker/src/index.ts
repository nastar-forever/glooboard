import {API_CORS_WHITELIST, Env} from "./_base";
import { hash_string, is_past_limit } from "./crypt";
import { Schema_ActiveStickNoteData, delete_note, get_note, get_notes, post_note, set_note } from "./notes";
import { Moderator, ModeratorFlagResult } from "./mod";
import { z, ZodType } from "zod";

export const Schema_FlagRequest = z.object({
    id: z.number().int()
});
export type FlagRequest = z.infer<typeof Schema_FlagRequest>;

const Schema_DeleteRequest = z.object({
    id: z.number().min(0)
});

type DeleteRequest = z.infer<typeof Schema_DeleteRequest>;

type BodCheckReturn<T extends ZodType> = {
    data: z.output<T>;
    retresp: null;
} | {
    data: null;
    retresp: Response;
}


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

function resp(data: any, request: Request, status = 200): Response {
    const cors = get_cors(request);

    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json",
            ...cors
        }
    })
}

async function bodcheck<T extends ZodType>(req: Request, schema: T): Promise<BodCheckReturn<T>> {
    const bad = () => ({
        data: null,
        retresp: resp({
            error: "Bad Request!",
            message: "Fields incomplete, in the wrong datatypes, or out of bounds"
        }, req, 400)
    });

    try {
        const result = schema.safeParse(await req.json());
        return result.success ? {data: result.data, retresp: null} : bad();
    } catch {
        return bad();
    }
}


export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);
        const ip = request.headers.get("CF-Connecting-IP");
        const ok = (msg: any = "") => resp(msg, request, 200);

        // idk what's this but sounds important enough
        if (request.method === "OPTIONS") {
            return new Response(null, {status: 204, headers: get_cors(request)})
        }
        
        
        if (!ip) return resp({error: "Bad Request!"}, request, 400);
        const iphash = await hash_string(ip, env.CRYPT_IPHASH_SALT);
        if (await is_past_limit(env, iphash)) {
            return resp({
                error: "Too many requests!",
                message: "Reached 20 RPM per IP, please wait for the next minute"
            }, request, 429);
        }


        if (request.method === "GET") {
            if (url.pathname === "/notes/get") {
                const since = Number(url.searchParams.get("since") ?? 0);
                const notes = await get_notes(env, Number.isFinite(since) ? since : 0);

                return ok(notes);
            }
        
        } else if (request.method === "POST") {
            if (url.pathname === "/notes/post") {
                const bcr = await bodcheck(request, Schema_ActiveStickNoteData);
                if (bcr.data === null && bcr.retresp) return bcr.retresp;
                const data = bcr.data;

                const appropriate = await moderator.is_appropriate(env, data.title, data.author);

                if (appropriate === null) {
                    console.error("Moderator can't be reached")
                    return resp({
                        error: "Internal server error",
                        message: "Cannot access automatic moderator"
                    }, request, 500);
                };

                if (!appropriate.every(Boolean)) {
                    return resp({
                        error: "Unprocessable content",
                        message: `${appropriate[0] ? "author" : "title"} containts inappropriate content`
                    }, request, 422);
                }
                
                const passive = await post_note(env, iphash, data);

                if (!passive) {
                    console.error("Database can't be reached");
                    return resp({
                        error: "Internal server error",
                        message: "Database cannot be accessed"
                    }, request, 500)
                };

                return ok();
            }


            if (url.pathname === "/notes/flag" || url.pathname === "/notes/deflag") {
                const bcr = await bodcheck(request, Schema_FlagRequest);
                if (bcr.data === null && bcr.retresp) return bcr.retresp;
                const data = bcr.data;

                const note = await get_note(env, data.id);
                if (!note) {
                    return resp({
                        error: "Unprocessable content",
                        message: "ID not found"
                    }, request, 422);
                }
                
                if (url.pathname === "/notes/flag") {
                    const audres = await moderator.is_appropriate(env, note.title, note.author);

                    if (audres && !audres.every(Boolean)) {
                        await delete_note(env, data.id, "", true);
                        return ok({
                            taken_down: true
                        })
                    } else {
                        const res = await moderator.flag(env, data.id, iphash);
                        if (res === ModeratorFlagResult.Unprocessed) return resp({
                            error: "Forbidden",
                            message: "Duplicate report"
                        }, request, 403)

                        return ok({
                            taken_down: res === ModeratorFlagResult.TakenDown
                        });
                    }


                } else {
                    const res = await moderator.deflag(env, data.id, iphash);
                    return res !== ModeratorFlagResult.Unprocessed ? ok({
                            taken_down: false
                        }
                    ) : resp({
                        error: "Unprocessable content",
                        message: "You're not flagging this note"
                    }, request, 422)
                }            
            }


            if (url.pathname === "/notes/delete") {
                const bcr = await bodcheck(request, Schema_DeleteRequest);
                if (bcr.data === null && bcr.retresp) return bcr.retresp;
                const data = bcr.data;

                const executed = await delete_note(env, data.id, iphash);
                if (!executed) {
                    return resp({
                        error: "Unauthorized",
                        message: "Note not found or not created by you"
                    }, request, 401)
                }

                return ok();
            }
        }

        return resp({error: "Not found"}, request, 404);
    }
};