import { blank_sticknote } from "./api.js";
import { BoardField, bound_to_rect, new_rect, NoteCreatorReturn, retrieve, Viewport } from "./component.js";


// REAL CONSTANTS
const LOGICAL_W = 1080;
const LOGICAL_H = 472.5; // 16:7


// Just constants
const boardfield_el = retrieve<HTMLElement>("#boardfield");
const newnote_bttn = retrieve<HTMLButtonElement>("#newnote");
const bfrect_real = bound_to_rect(boardfield_el.getBoundingClientRect());


function new_note(): NoteCreatorReturn {
    const note = document.createElement("div");
    const at_cont = document.createElement("div");
    const author = document.createElement("div");
    const title = document.createElement("div");
    const progbar = document.createElement("div");
    
    note.classList.add("note");
    at_cont.classList.add("flex-column", "note-atcont");
    author.classList.add("note-author");
    title.classList.add("note-title");
    progbar.classList.add("note-progbar");

    at_cont.appendChild(author);
    at_cont.appendChild(title);
    note.appendChild(at_cont);
    note.appendChild(progbar);

    return {
        notediv: note,
        titlediv: title,
        authordiv: author
    };
}

const viewport = new Viewport(
    LOGICAL_W, bfrect_real.w
);

const boardfield = new BoardField(
    viewport,
    boardfield_el,
    newnote_bttn,
    new_note,
    ["holding"],
    ["cannot_place"],
    ["pending", "running"],
    ["placed", "accepted"],
    ["rejected"],
    [new_rect(0, 0, LOGICAL_W, LOGICAL_H)]
);



// EVENT LISTENERS (+ ResizeObserver)
new ResizeObserver(() => {
    viewport.resize(boardfield_el.clientWidth, boardfield_el);
}).observe(boardfield_el);

newnote_bttn.addEventListener("click", (event: MouseEvent) => {
    boardfield.hand_note(blank_sticknote(), event.clientX, event.clientY);
});

document.addEventListener("mousemove", (event: MouseEvent) => {
    boardfield.update_pos(event.clientX, event.clientY);
});

document.addEventListener("wheel", (event: WheelEvent) => {
    boardfield.update_rot(event.deltaY);
});

document.addEventListener("keyup", (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;

    if (event.key !== "Escape" || target.closest("input, textarea, select, [contenteditable='true']")) {
        return;
    }

    boardfield.release(true);
});

document.addEventListener("click", async (event: MouseEvent) => {
    const target = event.target as HTMLElement;

    if (target.closest("button, a, input")) {
        return;
    };

    await boardfield.place();
}, { capture: true });