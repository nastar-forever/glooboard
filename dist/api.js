import { choice, rand_int } from "./helpers.js";
;
;
export const INTERFACE_VERSION_LATEST = 0;
export const TIMEOUT_MS = 10_000;
export function async_delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
export function blank_sticknote() {
    return {
        interface_version: INTERFACE_VERSION_LATEST,
        title: "Lorem ipsum",
        author: "@anonymous",
        rotation: rand_int(-15, 15),
        classes: [`variant-${choice(["a", "b"])}`]
    };
}
export function get_board(sincetime) {
    return [blank_sticknote()];
}
export async function post(sticknote, controller) {
    // MOCK TEST GROUND
    await async_delay(500); // Simulate load
    return rand_int(1, 3) == 3 ? 2 /* POST_RESULT.Rejected */ : 0 /* POST_RESULT.Success */;
}
