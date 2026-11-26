;
;
export const INTERFACE_VERSION_LATEST = 0;
function _unimplemented() {
    return {
        "interface_version": INTERFACE_VERSION_LATEST,
        "title": "Lorem ipsum",
        "author": "devs",
        "styles": []
    };
}
export function get_board(sincetime) {
    return [_unimplemented()];
}
export function upload(sticknote) {
    return true;
}
