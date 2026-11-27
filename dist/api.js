;
;
export const INTERFACE_VERSION_LATEST = 0;
export const TIMEOUT_MS = 10_000;
export function blank_sticknote() {
    return {
        interface_version: INTERFACE_VERSION_LATEST,
        title: "Lorem ipsum",
        author: "devs",
        rotation: 0,
        styles: []
    };
}
export function get_board(sincetime) {
    return [blank_sticknote()];
}
export async function post(sticknote, controller) {
    return 0 /* POST_RESULT.Success */;
}
