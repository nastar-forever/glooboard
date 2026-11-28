import { blank_sticknote } from "./api.js";
import { BoardField, bound_to_rect, new_rect, retrieve, Viewport } from "./component.js";


// REAL CONSTANTS
const LOGICAL_W = 1080;
const LOGICAL_H = 472.5; // 16:7


// Just constants
const boardfield_el = retrieve<HTMLElement>("#boardfield");
const newnote_bttn = retrieve<HTMLButtonElement>("#newnote");
const bfrect_real = bound_to_rect(boardfield_el.getBoundingClientRect());


function new_note(): HTMLElement {
    const note = document.createElement("div");
    const progbar = document.createElement("div");
    
    note.classList.add("note");
    note.classList.add("note-progbar");
    note.appendChild(progbar);
    return note;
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