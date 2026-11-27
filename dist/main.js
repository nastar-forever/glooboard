import { blank_sticknote } from "./api.js";
import { BoardField, new_rect, retrieve, Viewport } from "./component.js";
const boardfield_el = retrieve("#boardfield");
const newnote_bttn = retrieve("#newnote");
const bfstyle = getComputedStyle(boardfield_el);
const bfrect_real = new_rect(Number(bfstyle.left), Number(bfstyle.top), Number(bfstyle.width), Number(bfstyle.height));
function new_note() {
    const note = document.createElement("div");
    const progbar = document.createElement("div");
    note.classList.add("note");
    note.classList.add("note-progbar");
    note.appendChild(progbar);
    return note;
}
const viewport = new Viewport(1080, 427.5, window.innerWidth, window.innerHeight, bfrect_real.x, bfrect_real.y);
const boardfield = new BoardField(viewport, boardfield_el, newnote_bttn, new_note, ["holding"], ["cannot_place"], ["pending"], ["placed", "accepted"], ["rejected"], [bfrect_real], [], 1);
newnote_bttn.addEventListener("click", (event) => {
    boardfield.hand_note(blank_sticknote(), event.clientX, event.clientY);
});
document.addEventListener("mousemove", (event) => {
    boardfield.update_pos(event.clientX, event.clientY);
});
document.addEventListener("wheel", (event) => {
    boardfield.update_rot(event.deltaY);
});
document.addEventListener("keyup", (event) => {
    const target = event.target;
    if (event.key !== "Escape" || target.closest("input, textarea, select, [contenteditable='true']")) {
        return;
    }
    boardfield.release(true);
});
document.addEventListener("click", async (event) => {
    const target = event.target;
    if (target.closest("button, a, input")) {
        return;
    }
    await boardfield.place();
}, { capture: true });
