import { post, POST_RESULT, StickNoteData, TIMEOUT_MS } from "./api.js";

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export function in_rect(posx: number, posy: number, width: number, height: number, rect: Rect): boolean {
    return (
        posx >= rect.x && posx + width <= rect.x + rect.w &&
        posy >= rect.y && posy + height <= rect.y + rect.h
    )
}

export function bound_to_rect(bound: DOMRect): Rect {
    return {
        x: bound.x,
        y: bound.y,
        w: bound.width,
        h: bound.height
    }
}

export type NoteCreator = () => HTMLElement;


class BoardField {
    private notes: StickNoteData[];
    private holding_note_el: HTMLElement|null = null;
    private holding_note: StickNoteData|null = null;
    private rotation: number = 0;
    readonly whitelist_zones: Rect[];

    constructor(
        readonly board: HTMLElement,
        readonly button: HTMLButtonElement,
        readonly create_note: NoteCreator,
        readonly holding_classes: string[],
        readonly cannot_place_classes: string[],
        readonly pending_classes: string[],
        readonly placed_classes: string[],
        readonly rejected_classes: string[],
        whitelist_zones?: Rect[],
        readonly blacklist_zones: Rect[] = [],
        public rotation_sens = 15,
        readonly notewitdth = 100,
        readonly noteheight = 100,
        readonly z_index = 0,
    ) {
        if (whitelist_zones) {
            this.whitelist_zones = whitelist_zones
        } else {
            const bound = board.getBoundingClientRect();
            this.whitelist_zones = [bound_to_rect(bound)]
        }

        this.notes = [];
    }

    private release() {
        this.holding_note_el = null;
        this.holding_note = null;
        this.rotation = 0;
    }

    hand_note(note: StickNoteData): boolean {
        if (this.holding_note_el) {
            return false;
        }

        this.holding_note = note;
        this.holding_note_el = this.create_note();
        this.board.appendChild(this.holding_note_el);
        this.holding_note_el.classList.add(...this.holding_classes, ...note.styles);

        return true;
    }

    update_rot(mdelta: number) {
       if (!this.holding_note_el) {
            return;
        }

        this.rotation += -mdelta * this.rotation_sens;
        this.holding_note_el.style.setProperty("--rotation", this.rotation + "deg");
    }

    update_pos(posx: number, posy: number) {
        if (!this.holding_note_el) {
            return;
        }

        const [w, h] = [this.notewitdth, this.noteheight];

        const can_place = (
            this.whitelist_zones.map((rect) => in_rect(posx, posy, w, h, rect)).some(Boolean) &&
            !this.blacklist_zones.map((rect) => in_rect(posx, posy, w, h, rect)).some(Boolean)
        );

        const method = can_place ? this.holding_note_el.classList.add : this.holding_note_el.classList.remove;
        method(...this.cannot_place_classes)

        this.holding_note_el.style.setProperty("top", posy+"px");
        this.holding_note_el.style.setProperty("left", posx+"px");
    }

    async place() {
        if (!this.holding_note_el || !this.holding_note) {
            return;
        }

        this.holding_note_el.classList.remove(...this.holding_classes);
        this.holding_note_el.classList.add(...this.pending_classes);
        
        this.button.disabled = true;
        this.holding_note_el.style.setProperty("--timeout", String(TIMEOUT_MS));

        const controller = new AbortController();
        const timeout_id = setTimeout(() => {controller.abort()}, TIMEOUT_MS);

        try {
            const posres = await post(this.holding_note, controller);
            this.holding_note_el.classList.add(...(posres === POST_RESULT.Rejected ? this.rejected_classes : this.placed_classes));
            
        } catch (err) {
            console.error(err);
            this.holding_note_el.classList.add(...this.placed_classes);
            
        } finally {
            this.holding_note_el.classList.remove(...this.pending_classes);
            clearTimeout(timeout_id);
            this.release();
        }
    }
}