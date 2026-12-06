import { post, POST_RESULT, sanitize_classes, ActiveStickNoteData, PassiveStickNoteData, TIMEOUT_MS, get_board, FLAG_RESULT, flag, deflag } from "./api.js";

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
};

export function retrieve<T extends Element>(selector: string): T {
    const element = document.querySelector<T>(selector);

    if (!element) {
        throw new Error(`Missing element: ${selector}`);
    }

    return element;
}

export function retrieve_all<T extends Element>(
    selector: string,
    buffer?: T[]
): NodeListOf<T> {
    const elements = document.querySelectorAll<T>(selector);

    if (elements.length <= 0) {
        throw new Error(`Missing element(s): ${selector}`);
    }

    if (buffer) {
        elements.forEach((el) => {
            buffer.push(el);
        })
    }

    return elements;
}

function same_note(a: ActiveStickNoteData, b: ActiveStickNoteData): boolean {
    return a.author === b.author && a.title === b.title &&
        a.x === b.x && a.y === b.y && a.rotation === b.rotation;
}

export function is_colliding(a: Rect, b: Rect): boolean {
    return (
        a.x >= b.x && a.x + a.w <= b.x + b.w &&
        a.y >= b.y && a.y + a.h <= b.y + b.h
    )
}

export function new_rect(x: number, y: number, w: number, h: number): Rect {
    return {
        x: x,
        y: y,
        w: w,
        h: h
    }
}

export function bound_to_rect(bound: DOMRect): Rect {
    return new_rect(bound.x, bound.y, bound.width, bound.height);
}

export class Viewport {
    private scale = 1;

    constructor(
        readonly logical_w: number,
        readonly real_w: number
    ) {
        this.resize(real_w);
    }

    resize(real_w: number, board?: HTMLElement) {
        this.scale = real_w / this.logical_w;
        board?.style.setProperty("--scale", String(this.scale));
    }

    from_real(real: number) {
        return real / this.scale;
    }

    from_logical(logical: number) {
        return logical * this.scale;
    }

    from_logical_vec(vec_logical: [number, number]): [number, number] {
        const [x, y] = vec_logical;
        return [this.from_logical(x), this.from_logical(y)];
    }

    from_real_vec(vec_real: [number, number]): [number, number] {
        const [x, y] = vec_real;
        return [this.from_real(x), this.from_real(y)];
    }
}

export interface NoteCreatorReturn {
    readonly notediv: HTMLElement;
    readonly titlediv: HTMLElement;
    readonly authordiv: HTMLElement;
};
export type NoteCreator = () => NoteCreatorReturn;

export class BoardField {
    private notes: PassiveStickNoteData[] = [];
    public holding_note_el: HTMLElement|null = null;
    public holding_title_el: HTMLElement|null = null;
    public holding_note: ActiveStickNoteData|null = null;
    private rotation: number = 0;
    public placeable: boolean = false;
    private known_ids = new Set<string>();

    private last_sync: number = 0;
    private pending_posts: ActiveStickNoteData[] = [];
    private sync_queue: Promise<unknown> = Promise.resolve();

    constructor(
        readonly viewport: Viewport,
        readonly board: HTMLElement,
        readonly button: HTMLButtonElement,
        readonly create_note: NoteCreator,
        readonly holding_classes: string[],
        readonly cannot_place_classes: string[],
        readonly pending_classes: string[],
        readonly placed_classes: string[],
        readonly rejected_classes: string[],
        readonly typing_classes: string[] = ["typing"],
        readonly whitelist_zones: Rect[] = [], // IN LOGICAL
        readonly blacklist_zones: Rect[] = [], // IN LOGICAL
        readonly max_title_length: number = 37,
        public rotation_sens = 15,             // degrees per wheel notch
        readonly note_w = 100,                 // IN LOGICAL
        readonly note_h = 100,                 // IN LOGICAL
    ) {
        if (!whitelist_zones.length) {
            this.whitelist_zones = [bound_to_rect(board.getBoundingClientRect())];
        }
    }

    apply_note_data(elements: NoteCreatorReturn, data: ActiveStickNoteData) {
        elements.authordiv.textContent = data.author;
        elements.titlediv.textContent = data.title;
        elements.notediv.style.setProperty("--rotation", data.rotation + "deg");
        elements.notediv.style.setProperty("--x", String(data.x));
        elements.notediv.style.setProperty("--y", String(data.y));
        elements.notediv.classList.add(...data.classes);
    }

    release(remove: boolean = false) {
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
    
    can_place(rect: Rect) {
        return (
            this.whitelist_zones.some((zone) => is_colliding(rect, zone)) &&
            !this.blacklist_zones.some((zone) => is_colliding(rect, zone))
        );
    }
    
    hand_note(note: ActiveStickNoteData, x: number, y: number): boolean {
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
        crret.titlediv.addEventListener("input", () => {this.sync_title()});
        this.begin_typing();
        return true;
    }

    update_rot(mdelta: number) {
       if (!this.holding_note_el) {
            return;
        }

        this.rotation += -Math.sign(mdelta) * this.rotation_sens;
        this.holding_note_el.style.setProperty("--rotation", this.rotation + "deg");
    }


    update_pos(clientX: number, clientY: number) {
        if (!this.holding_note_el || !this.holding_note) {
            return;
        }

        const bbound = this.board.getBoundingClientRect();
        const [x, y] = this.viewport.from_real_vec([clientX - bbound.x, clientY - bbound.y]);

        this.placeable = this.can_place(new_rect(x, y, this.note_w, this.note_h));
        
        if (this.placeable) {
            this.holding_note_el.classList.remove(...this.cannot_place_classes);
        } else {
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
        const timeout_id = setTimeout(() => {controller.abort()}, TIMEOUT_MS);

        this.pending_posts.push(data);

        let res = POST_RESULT.Failed;
        try {
            res = await post(data, controller);
        } catch (err) {
            console.error(err);
        } finally {
            clearTimeout(timeout_id);
        }

        if (res !== POST_RESULT.Success) {
            this.pending_posts = this.pending_posts.filter((post) => post !== data);
        }

        el.classList.add(...(res === POST_RESULT.Rejected ? this.rejected_classes : this.placed_classes));
        el.classList.remove(...this.pending_classes);

        if (res === POST_RESULT.Success) {
            try {
                await this.sync();
            } catch (err) {
                console.error(err);
            }
        }
    }


    /// TYPING HANDLING
    private get typing() {
        return !!this.holding_title_el && document.activeElement === this.holding_title_el; // Without !!, it would be null
    }

    private caret_to_end(el: HTMLElement) { // Little trick so the caret is placed at the end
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


    private _init_note_els(notes: PassiveStickNoteData[]) {
        const notes_el = notes.map(() => this.create_note());
        notes_el.forEach((el, i) => {
            this.board.appendChild(el.notediv);
            this.apply_note_data(el, notes[i]);
            el.notediv.dataset.id = notes[i].id;
        });
    }

    handle_key(event: KeyboardEvent, on_exit = () => {}): boolean {
        if (!this.holding_note_el || event.ctrlKey || event.metaKey || event.altKey) {
            return false;
        }

        if (event.key === "Escape") {
            if (!event.repeat) {
                if (this.typing) {
                    this.end_typing();
                } else {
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

    
    private register(notes: PassiveStickNoteData[]) {
        for (const n of notes) {
            this.known_ids.add(n.id);
            this.notes.push(n);
        }
    }

    set_notes(notes: PassiveStickNoteData[]) {
        this.notes = [];
        this.known_ids.clear();
        this.register(notes);
        this._init_note_els(notes);
    }

    extend_notes(notes: PassiveStickNoteData[]) {
        this.register(notes);
        this._init_note_els(notes);
    }

    get_note(id: string): PassiveStickNoteData | undefined {
        return this.notes.find((n) => n.id === id);
    }

    remove_note(id: string) {
        this.board.querySelector(`.note[data-id="${CSS.escape(id)}"]`)?.remove();
        this.notes = this.notes.filter((n) => n.id !== id); // known_ids is kept so sync won't re-add it
    }


    private async _sync() {
        const all = await get_board(this.last_sync);
        if (all.length) {
            this.last_sync = Math.max(...all.map((n) => n.created_at));
        }
        const fresh = all.filter((n) => !this.known_ids.has(n.id));

        const own: PassiveStickNoteData[] = [];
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

    sync(): Promise<void> {
        const run = this.sync_queue.then(() => this._sync());
        this.sync_queue = run.catch(() => {});
        return run;
    }
}


export class MouseFollower {
    private default_display: string = "block";
    constructor(
        readonly element: HTMLElement,
        public offset_x: number,
        public offset_y: number
    ) {
        this.read_display();
    }

    private read_display() {
        this.default_display = this.element.style.getPropertyValue("display");
    }

    update(mx: number, my: number) {
        this.element.style.setProperty("left", mx + this.offset_x + "px");
        this.element.style.setProperty("top", my + this.offset_y + "px");
    }

    show(show: boolean) {
        if (!show) {
            this.read_display();
        }

        this.element.style.setProperty("display", show ? this.default_display : "none");
    }
}


export class ReportController {
    private current: HTMLElement | null = null;
    private current_id: string | null = null;
    private busy = false;
    private hide_timer: number | undefined;
    private reported: Set<string>;

    constructor(
        readonly boardfield: BoardField,
        readonly button: HTMLButtonElement,
        readonly blur: HTMLElement,
        readonly enabled: () => boolean = () => true,
        readonly storage_key = "glooboard:reported",
        readonly grace_ms = 120
    ) {
        this.reported = this.load();

        const board = boardfield.board;

        board.addEventListener("mouseover", (event) => {
            const target = event.target as HTMLElement;
            const note = target.closest<HTMLElement>(".note[data-id]");

            if (this.button.contains(target)) {
                this.cancel_hide();
            } else if (note) {
                this.show(note);
            } else {
                this.schedule_hide();
            }
        });

        board.addEventListener("mouseleave", () => this.schedule_hide());
        button.addEventListener("click", () => { void this.toggle(); });
    }

    private load(): Set<string> {
        try {
            return new Set(JSON.parse(localStorage.getItem(this.storage_key) ?? "[]"));
        } catch {
            return new Set();
        }
    }

    private save() {
        try {
            localStorage.setItem(this.storage_key, JSON.stringify([...this.reported]));
        } catch (err) {
            console.error(err);
        }
    }

    private cancel_hide() {
        clearTimeout(this.hide_timer);
    }

    private schedule_hide() {
        this.cancel_hide();
        this.hide_timer = window.setTimeout(() => this.hide(), this.grace_ms);
    }

    private show(note: HTMLElement) {
        this.cancel_hide();
        if (this.current === note || !this.enabled()) {
            return;
        }

        const id = note.dataset.id!;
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

        this.render();
        this.button.hidden = false;
        this.place(data); // after unhiding, so offsetWidth is measurable
    }

    hide() {
        this.cancel_hide();
        this.current?.classList.remove("focused");
        this.boardfield.board.classList.remove("focusing");
        this.blur.classList.remove("active");
        this.button.hidden = true;
        this.current = null;
        this.current_id = null;
    }

    private place(data: PassiveStickNoteData) {
        const { viewport, note_h } = this.boardfield;
        const rad = data.rotation * Math.PI / 180;

        const x = viewport.from_logical(data.x - note_h * Math.sin(rad));
        const y = viewport.from_logical(data.y + note_h * Math.cos(rad));

        // A clockwise tilt drops the bottom edge toward the right; push the button down to stay clear of it
        const clear = Math.max(0, Math.sin(rad)) * this.button.offsetWidth;

        this.button.style.left = x + "px";
        this.button.style.top = y + clear + "px";
    }

    private render() {
        const on = this.current_id !== null && this.reported.has(this.current_id);
        this.button.textContent = on ? "Reported" : "Report";
        this.button.classList.toggle("reported", on);
        this.button.disabled = this.busy;
    }

    private async toggle() {
        const id = this.current_id;
        if (!id || this.busy) {
            return;
        }

        const was = this.reported.has(id);
        this.busy = true;
        this.render();

        const res = was ? await deflag(id) : await flag(id);
        this.busy = false;

        if (res === FLAG_RESULT.Failed) {
            this.render();
            return;
        }

        if (res === FLAG_RESULT.TakenDown || res === FLAG_RESULT.Gone) {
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
        } else {
            this.reported.add(id);
        }

        this.save();
        if (this.current_id === id) {
            this.render();
        }
    }
}