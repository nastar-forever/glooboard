import { post, sanitize_classes, TIMEOUT_MS, get_board, flag, deflag } from "./api.js";
;
export function retrieve(selector) {
    const element = document.querySelector(selector);
    if (!element) {
        throw new Error(`Missing element: ${selector}`);
    }
    return element;
}
export function retrieve_all(selector, buffer) {
    const elements = document.querySelectorAll(selector);
    if (elements.length <= 0) {
        throw new Error(`Missing element(s): ${selector}`);
    }
    if (buffer) {
        elements.forEach((el) => {
            buffer.push(el);
        });
    }
    return elements;
}
function same_note(a, b) {
    return a.author === b.author && a.title === b.title &&
        a.x === b.x && a.y === b.y && a.rotation === b.rotation;
}
export function is_colliding(a, b) {
    return (a.x >= b.x && a.x + a.w <= b.x + b.w &&
        a.y >= b.y && a.y + a.h <= b.y + b.h);
}
export function new_rect(x, y, w, h) {
    return {
        x: x,
        y: y,
        w: w,
        h: h
    };
}
export function bound_to_rect(bound) {
    return new_rect(bound.x, bound.y, bound.width, bound.height);
}
export class Viewport {
    logical_w;
    real_w;
    scale = 1;
    constructor(logical_w, real_w) {
        this.logical_w = logical_w;
        this.real_w = real_w;
        this.resize(real_w);
    }
    resize(real_w, board) {
        this.scale = real_w / this.logical_w;
        board?.style.setProperty("--scale", String(this.scale));
    }
    from_real(real) {
        return real / this.scale;
    }
    from_logical(logical) {
        return logical * this.scale;
    }
    from_logical_vec(vec_logical) {
        const [x, y] = vec_logical;
        return [this.from_logical(x), this.from_logical(y)];
    }
    from_real_vec(vec_real) {
        const [x, y] = vec_real;
        return [this.from_real(x), this.from_real(y)];
    }
}
;
export class BoardField {
    viewport;
    board;
    button;
    create_note;
    holding_classes;
    cannot_place_classes;
    pending_classes;
    placed_classes;
    rejected_classes;
    typing_classes;
    whitelist_zones;
    blacklist_zones;
    max_title_length;
    rotation_sens;
    note_w;
    note_h;
    notes = [];
    holding_note_el = null;
    holding_title_el = null;
    holding_note = null;
    rotation = 0;
    placeable = false;
    known_ids = new Set();
    last_sync = 0;
    pending_posts = [];
    sync_queue = Promise.resolve();
    constructor(viewport, board, button, create_note, holding_classes, cannot_place_classes, pending_classes, placed_classes, rejected_classes, typing_classes = ["typing"], whitelist_zones = [], // IN LOGICAL
    blacklist_zones = [], // IN LOGICAL
    max_title_length = 37, rotation_sens = 15, // degrees per wheel notch
    note_w = 100, // IN LOGICAL
    note_h = 100) {
        this.viewport = viewport;
        this.board = board;
        this.button = button;
        this.create_note = create_note;
        this.holding_classes = holding_classes;
        this.cannot_place_classes = cannot_place_classes;
        this.pending_classes = pending_classes;
        this.placed_classes = placed_classes;
        this.rejected_classes = rejected_classes;
        this.typing_classes = typing_classes;
        this.whitelist_zones = whitelist_zones;
        this.blacklist_zones = blacklist_zones;
        this.max_title_length = max_title_length;
        this.rotation_sens = rotation_sens;
        this.note_w = note_w;
        this.note_h = note_h;
        if (!whitelist_zones.length) {
            this.whitelist_zones = [bound_to_rect(board.getBoundingClientRect())];
        }
    }
    apply_note_data(elements, data) {
        elements.authordiv.textContent = data.author;
        elements.titlediv.textContent = data.title;
        elements.notediv.style.setProperty("--rotation", data.rotation + "deg");
        elements.notediv.style.setProperty("--x", String(data.x));
        elements.notediv.style.setProperty("--y", String(data.y));
        elements.notediv.classList.add(...data.classes);
    }
    release(remove = false) {
        if (this.holding_title_el) {
            this.holding_title_el.blur();
            this.holding_title_el.removeAttribute("contenteditable");
        }
        if (remove) {
            this.holding_note_el?.remove();
        }
        this.holding_note_el = null;
        this.holding_title_el = null;
        this.holding_note = null;
        this.rotation = 0;
        this.placeable = false;
        this.button.disabled = false;
    }
    can_place(rect) {
        return (this.whitelist_zones.some((zone) => is_colliding(rect, zone)) &&
            !this.blacklist_zones.some((zone) => is_colliding(rect, zone)));
    }
    hand_note(note, x, y) {
        if (this.holding_note_el) {
            return false;
        }
        this.button.disabled = true;
        note.title = "";
        this.holding_note = note;
        this.rotation = note.rotation;
        const crret = this.create_note();
        this.holding_note_el = crret.notediv;
        this.holding_title_el = crret.titlediv;
        this.apply_note_data(crret, note);
        this.holding_note_el.classList.add(...this.holding_classes);
        this.board.appendChild(this.holding_note_el);
        this.update_pos(x, y);
        this.holding_note.classes = sanitize_classes([...this.holding_note_el.classList.values()]);
        crret.titlediv.contentEditable = "plaintext-only";
        crret.titlediv.addEventListener("input", () => { this.sync_title(); });
        this.begin_typing();
        return true;
    }
    update_rot(mdelta) {
        if (!this.holding_note_el) {
            return;
        }
        this.rotation += -Math.sign(mdelta) * this.rotation_sens;
        this.holding_note_el.style.setProperty("--rotation", this.rotation + "deg");
    }
    update_pos(clientX, clientY) {
        if (!this.holding_note_el || !this.holding_note) {
            return;
        }
        const bbound = this.board.getBoundingClientRect();
        const [x, y] = this.viewport.from_real_vec([clientX - bbound.x, clientY - bbound.y]);
        this.placeable = this.can_place(new_rect(x, y, this.note_w, this.note_h));
        if (this.placeable) {
            this.holding_note_el.classList.remove(...this.cannot_place_classes);
        }
        else {
            this.holding_note_el.classList.add(...this.cannot_place_classes);
        }
        this.holding_note.x = x;
        this.holding_note.y = y;
        this.holding_note_el.style.setProperty("--x", String(x));
        this.holding_note_el.style.setProperty("--y", String(y));
    }
    async place() {
        if (!this.holding_note_el || !this.holding_note || !this.placeable) {
            return;
        }
        const el = this.holding_note_el;
        const data = this.holding_note;
        this.release();
        el.classList.remove(...this.holding_classes);
        el.classList.add(...this.pending_classes);
        el.style.setProperty("--timeout", TIMEOUT_MS + "ms");
        const controller = new AbortController();
        const timeout_id = setTimeout(() => { controller.abort(); }, TIMEOUT_MS);
        this.pending_posts.push(data);
        let res = 1 /* POST_RESULT.Failed */;
        try {
            res = await post(data, controller);
        }
        catch (err) {
            console.error(err);
        }
        finally {
            clearTimeout(timeout_id);
        }
        if (res !== 0 /* POST_RESULT.Success */) {
            this.pending_posts = this.pending_posts.filter((post) => post !== data);
        }
        el.classList.add(...(res === 2 /* POST_RESULT.Rejected */ ? this.rejected_classes : this.placed_classes));
        el.classList.remove(...this.pending_classes);
        if (res === 0 /* POST_RESULT.Success */) {
            try {
                await this.sync();
            }
            catch (err) {
                console.error(err);
            }
        }
    }
    /// TYPING HANDLING
    get typing() {
        return !!this.holding_title_el && document.activeElement === this.holding_title_el; // Without !!, it would be null
    }
    caret_to_end(el) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
    }
    begin_typing() {
        const el = this.holding_title_el;
        if (!el) {
            return;
        }
        this.caret_to_end(el);
    }
    end_typing() {
        this.holding_title_el?.blur();
    }
    sync_title() {
        if (!this.holding_title_el || !this.holding_note) {
            return;
        }
        const raw = this.holding_title_el.textContent ?? "";
        const clean = raw.replace(/[\r\n]+/g, " ").slice(0, this.max_title_length);
        if (clean !== raw) {
            this.holding_title_el.textContent = clean;
            this.caret_to_end(this.holding_title_el);
        }
        this.holding_note.title = clean;
    }
    _init_note_els(notes) {
        const notes_el = notes.map(() => this.create_note());
        notes_el.forEach((el, i) => {
            this.board.appendChild(el.notediv);
            this.apply_note_data(el, notes[i]);
            el.notediv.dataset.id = notes[i].id;
        });
    }
    handle_key(event, on_exit = () => { }) {
        if (!this.holding_note_el || event.ctrlKey || event.metaKey || event.altKey) {
            return false;
        }
        if (event.key === "Escape") {
            if (!event.repeat) {
                if (this.typing) {
                    this.end_typing();
                }
                else {
                    this.release(true);
                    on_exit();
                }
            }
            return true;
        }
        if (event.key === "Enter") {
            this.end_typing();
            return true;
        }
        // Re-enter on any key
        if (!this.typing && (event.key.length === 1 || event.key === "Backspace")) {
            this.begin_typing();
        }
        return false;
    }
    register(notes) {
        for (const n of notes) {
            this.known_ids.add(n.id);
            this.notes.push(n);
        }
    }
    set_notes(notes) {
        this.notes = [];
        this.known_ids.clear();
        this.register(notes);
        this._init_note_els(notes);
    }
    extend_notes(notes) {
        this.register(notes);
        this._init_note_els(notes);
    }
    get_note(id) {
        return this.notes.find((n) => n.id === id);
    }
    remove_note(id) {
        this.board.querySelector(`.note[data-id="${CSS.escape(id)}"]`)?.remove();
        this.notes = this.notes.filter((n) => n.id !== id); // known_ids is kept so sync won't re-add it
    }
    async _sync() {
        const all = await get_board(this.last_sync);
        if (all.length) {
            this.last_sync = Math.max(...all.map((n) => n.created_at));
        }
        const fresh = all.filter((n) => !this.known_ids.has(n.id));
        const own = [];
        for (const n of fresh) {
            const i = this.pending_posts.findIndex((p) => same_note(n, p));
            if (i !== -1) {
                this.pending_posts.splice(i, 1);
                own.push(n);
            }
        }
        this.register(own);
        this.extend_notes(fresh.filter((n) => !own.includes(n)));
    }
    sync() {
        const run = this.sync_queue.then(() => this._sync());
        this.sync_queue = run.catch(() => { });
        return run;
    }
}
export class MouseFollower {
    element;
    offset_x;
    offset_y;
    default_display = "block";
    constructor(element, offset_x, offset_y) {
        this.element = element;
        this.offset_x = offset_x;
        this.offset_y = offset_y;
        this.read_display();
    }
    read_display() {
        this.default_display = this.element.style.getPropertyValue("display");
    }
    update(mx, my) {
        this.element.style.setProperty("left", mx + this.offset_x + "px");
        this.element.style.setProperty("top", my + this.offset_y + "px");
    }
    show(show) {
        if (!show) {
            this.read_display();
        }
        this.element.style.setProperty("display", show ? this.default_display : "none");
    }
}
export class ReportController {
    boardfield;
    button;
    blur;
    board_blur;
    enabled;
    storage_key;
    grace_ms;
    current = null;
    current_id = null;
    busy = false;
    hide_timer;
    reported;
    constructor(boardfield, button, blur, board_blur, enabled = () => true, storage_key = "glooboard:reported", grace_ms = 120) {
        this.boardfield = boardfield;
        this.button = button;
        this.blur = blur;
        this.board_blur = board_blur;
        this.enabled = enabled;
        this.storage_key = storage_key;
        this.grace_ms = grace_ms;
        this.reported = this.load();
        const board = boardfield.board;
        board.addEventListener("mouseover", (event) => {
            const target = event.target;
            const note = target.closest(".note[data-id]");
            if (this.button.contains(target)) {
                this.cancel_hide();
            }
            else if (note) {
                this.show(note);
            }
            else {
                this.schedule_hide();
            }
        });
        board.addEventListener("mouseleave", () => this.schedule_hide());
        button.addEventListener("click", () => { void this.toggle(); });
    }
    load() {
        try {
            return new Set(JSON.parse(localStorage.getItem(this.storage_key) ?? "[]"));
        }
        catch {
            return new Set();
        }
    }
    save() {
        try {
            localStorage.setItem(this.storage_key, JSON.stringify([...this.reported]));
        }
        catch (err) {
            console.error(err);
        }
    }
    cancel_hide() {
        clearTimeout(this.hide_timer);
    }
    schedule_hide() {
        this.cancel_hide();
        this.hide_timer = window.setTimeout(() => this.hide(), this.grace_ms);
    }
    show(note) {
        this.cancel_hide();
        if (this.current === note || !this.enabled()) {
            return;
        }
        const id = note.dataset.id;
        const data = this.boardfield.get_note(id);
        if (!data) {
            return;
        }
        this.hide();
        this.current = note;
        this.current_id = id;
        note.classList.add("focused");
        this.boardfield.board.classList.add("focusing");
        this.blur.classList.add("active");
        this.board_blur.classList.add("active");
        this.render();
        this.button.hidden = false;
        this.place(data); // after unhiding, so offsetWidth is measurable
    }
    hide() {
        this.cancel_hide();
        this.current?.classList.remove("focused");
        this.boardfield.board.classList.remove("focusing");
        this.blur.classList.remove("active");
        this.board_blur.classList.remove("active");
        this.button.hidden = true;
        this.current = null;
        this.current_id = null;
    }
    place(data) {
        const { viewport, note_h } = this.boardfield;
        const rad = data.rotation * Math.PI / 180;
        this.button.style.left = viewport.from_logical(data.x - note_h * Math.sin(rad)) + "px";
        this.button.style.top = viewport.from_logical(data.y + note_h * Math.cos(rad)) + "px";
        this.button.style.setProperty("--rotation", data.rotation + "deg");
    }
    render() {
        const on = this.current_id !== null && this.reported.has(this.current_id);
        this.button.textContent = on ? "Reported" : "Report";
        this.button.classList.toggle("reported", on);
        this.button.disabled = this.busy;
    }
    async toggle() {
        const id = this.current_id;
        if (!id || this.busy) {
            return;
        }
        const was = this.reported.has(id);
        this.busy = true;
        this.render();
        const res = was ? await deflag(id) : await flag(id);
        this.busy = false;
        if (res === 4 /* FLAG_RESULT.Failed */) {
            this.render();
            return;
        }
        if (res === 1 /* FLAG_RESULT.TakenDown */ || res === 3 /* FLAG_RESULT.Gone */) {
            this.reported.delete(id);
            this.save();
            if (this.current_id === id) {
                this.hide();
            }
            this.boardfield.remove_note(id);
            return;
        }
        if (was) {
            this.reported.delete(id);
        }
        else {
            this.reported.add(id);
        }
        this.save();
        if (this.current_id === id) {
            this.render();
        }
    }
}
