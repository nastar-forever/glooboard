import { blank_sticknote, SYNC_INTERVAL_MS } from "./api.js";
import { BoardField, bound_to_rect, MouseFollower, new_rect, NoteCreatorReturn, ReportController, retrieve, Viewport } from "./component.js";


// REAL CONSTANTS
const LOGICAL_W = 1080;
const LOGICAL_H = 472.5; // 16:7


// Just constants
const boardfield_el = retrieve<HTMLElement>("#boardfield");
const newnote_bttn = retrieve<HTMLButtonElement>("#newnote");

const post_notif_el = retrieve<HTMLElement>("#postit-notif");
const post_acc_el = retrieve<HTMLButtonElement>("#postit-acc-bttn");
const post_ret_el = retrieve<HTMLButtonElement>("#postit-ret-bttn");
const post_prev_author = retrieve<HTMLElement>("#postit-author-div");
const post_prev_content = retrieve<HTMLElement>("#postit-content-div");

const controls_guide = retrieve<HTMLElement>("#hint-controls");
const report_bttn_el = retrieve<HTMLButtonElement>("#report-bttn");

const screen_blur_el = retrieve<HTMLElement>("#overpage-screenblur");
const board_blur_el = retrieve<HTMLElement>("#board-blur")

const bfrect_real = bound_to_rect(boardfield_el.getBoundingClientRect());
const cgbound = controls_guide.getBoundingClientRect();
const controls_guide_follower = new MouseFollower(controls_guide, -cgbound.width, -cgbound.height);
controls_guide_follower.show(false);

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
    ["typing"],
    [new_rect(0, 0, LOGICAL_W, LOGICAL_H)]
);

boardfield.sync().catch(console.error);


// EVENT LISTENERS (+ ResizeObserver)
setInterval(() => {
    if (!document.hidden) {
        boardfield.sync().catch(console.error);
    }
}, SYNC_INTERVAL_MS)


let active_posting = true;

new ResizeObserver(() => {
    viewport.resize(boardfield_el.clientWidth, boardfield_el);
}).observe(boardfield_el);

const reporter = new ReportController(
    boardfield,
    report_bttn_el,
    screen_blur_el,
    board_blur_el,
    () => active_posting && !boardfield.holding_note_el
)

newnote_bttn.addEventListener("click", (event: MouseEvent) => {
    boardfield.hand_note(blank_sticknote(), event.clientX, event.clientY);
    controls_guide_follower.show(true);
    reporter.hide();
});

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        boardfield.sync().catch(console.error);
    }
})

document.addEventListener("mousemove", (event: MouseEvent) => {
    if (!active_posting) {
        return;
    }

    boardfield.update_pos(event.clientX, event.clientY);
    controls_guide_follower.update(event.clientX, event.clientY);
});

document.addEventListener("wheel", (event: WheelEvent) => {
    if (!active_posting) {
        return;
    }
    boardfield.update_rot(event.deltaY);
});

document.addEventListener("keydown", (event: KeyboardEvent) => {
    if (!active_posting) {
        return;
    }

    if (boardfield.handle_key(event, () => {controls_guide_follower.show(false)})) {
        event.preventDefault();
    }
});

document.addEventListener("click", async (event: MouseEvent) => {
    if (!active_posting || !boardfield.holding_note || !boardfield.holding_note_el || !boardfield.placeable) {
        return;
    }

    if (!!boardfield.holding_note && !boardfield.holding_note.title.length) {
        boardfield.begin_typing();
        return;
    }

    const target = event.target as HTMLElement;

    if (target.closest("button, a, input")) {
        return;
    };

    post_notif_el.style.setProperty("display", "block");
    post_prev_author.textContent = boardfield.holding_note.author;
    post_prev_content.textContent = boardfield.holding_note.title;
    active_posting = false;
    controls_guide_follower.show(false);
}, { capture: true });


post_ret_el.addEventListener("click", () => {
    post_notif_el.style.setProperty("display", "none");
    controls_guide_follower.show(true);
    active_posting = true;
});

post_acc_el.addEventListener("click", async () => {
    post_notif_el.style.setProperty("display", "none");
    await boardfield.place();
    active_posting = true;
});