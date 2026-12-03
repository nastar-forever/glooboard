import {Env} from "./_base";

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === "/notes/get") {
        }

        return new Response("Not found", {status: 404});
    }
};