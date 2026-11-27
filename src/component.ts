import { post, POST_RESULT, StickNoteData, TIMEOUT_MS } from "./api.js";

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

export function in_rect(posx: number, posy: number, width: number, height: number, rect: Rect): boolean {
    return (
        posx >= rect.x && posx + width <= rect.x + rect.w &&
        posy >= rect.y && posy + height <= rect.y + rect.h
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
    private readonly scale_x: number;
    private readonly scale_y: number;

    constructor(
        logical_w: number,
        logical_h: number,
        real_w: number,
        real_h: number,
        readonly logical_offset_x: number,
        readonly logical_offset_y: number
    ) {
        this.scale_x = real_w / logical_w;
        this.scale_y = real_h / logical_h;
    }

    scale_vec_logical(logical_x: number, logical_y: number): [number, number] {
        return [logical_x * this.scale_x, logical_y * this.scale_y]
    }

    scale_vec_real(real_x: number, real_y: number): [number, number] {
        return [real_x / this.scale_x, real_y / this.scale_y]
    }

    scale_logical(rect_logical: Rect): Rect {
        return new_rect(
            ...this.scale_vec_logical(rect_logical.x, rect_logical.y),
            ...this.scale_vec_logical(rect_logical.w, rect_logical.h)
        );
    }

    scale_real(rect_real: Rect): Rect {
        return new_rect(
            ...this.scale_vec_real(rect_real.x, rect_real.y),
            ...this.scale_vec_real(rect_real.w, rect_real.h)
        )
    }

    project_pos_logical(logical_x: number, logical_y: number): [number, number] {
        logical_x -= this.logical_offset_x;
        logical_y -= this.logical_offset_y;
        return this.scale_vec_logical(logical_x, logical_y);
    }

    project_pos_real(real_x: number, real_y: number): [number, number] {
        let [logical_x, logical_y] = this.scale_vec_real(real_x, real_y);
        logical_x += this.logical_offset_x;
        logical_y += this.logical_offset_y;
        return [logical_x, logical_y];
    }

    project_logical(rect_logical: Rect): Rect {
        const crect_logical = {...rect_logical};
        crect_logical.x -= this.logical_offset_x;
        crect_logical.y -= this.logical_offset_y;

        return this.scale_logical(crect_logical);
    }

    project_real(rect_real: Rect): Rect {
        const rect_logical = this.scale_real(rect_real);
        rect_logical.x += this.logical_offset_x;
        rect_logical.y += this.logical_offset_y;
        return rect_logical
    }
}

export type NoteCreator = () => HTMLElement;

export class BoardField {
    private notes: StickNoteData[];
    private holding_note_el: HTMLElement|null = null;
    private holding_note: StickNoteData|null = null;
    private rotation: number = 0;
    readonly whitelist_zones: Rect[];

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
        whitelist_zones?: Rect[], // IN REAL
        readonly blacklist_zones: Rect[] = [], // IN REAL
        public rotation_sens = 15,
        readonly notewitdth = 100, // IN LOGICAL
        readonly noteheight = 100, // IN LOGICAL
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

    release(remove: boolean = false) {
        if (remove && this.holding_note_el) {
            this.holding_note_el.remove();
        }
        this.holding_note_el = null;
        this.holding_note = null;
        this.rotation = 0;
        this.button.disabled = false;
    }

    hand_note(note: StickNoteData, posx: number, posy: number): boolean {
        if (this.holding_note_el) {
            return false;
        }

        this.button.disabled = true;

        this.holding_note = note;
        this.holding_note_el = this.create_note();
        this.board.appendChild(this.holding_note_el);
        this.holding_note_el.classList.add(...this.holding_classes, ...note.styles);

        this.update_pos(posx, posy);

        return true;
    }

    update_rot(mdelta: number) {
       if (!this.holding_note_el) {
            return;
        }

        this.rotation += -mdelta * this.rotation_sens;
        this.holding_note_el.style.setProperty("--rotation", this.rotation + "deg");
    }

    can_place(posx: number, posy: number, w: number, h: number) {
        return (
            this.whitelist_zones.map((rect) => in_rect(posx, posy, w, h, rect)).some(Boolean) &&
            !this.blacklist_zones.map((rect) => in_rect(posx, posy, w, h, rect)).some(Boolean)
        );
    }

    update_pos(x: number, y: number) {
        const note_rect = new_rect(x, y, this.notewitdth, this.noteheight);
        const real_note_rect = this.viewport.scale_real(note_rect);
        const [posx, posy, w, h] = [real_note_rect.x, real_note_rect.y, real_note_rect.w, real_note_rect.h];

        if (!this.holding_note_el) {
            return;
        }

        if (this.can_place(posx, posy, w, h)) {
            this.holding_note_el.classList.remove(...this.cannot_place_classes);
        } else {
            this.holding_note_el.classList.add(...this.cannot_place_classes);
        }

        this.holding_note_el.style.setProperty("top", posy+"px");
        this.holding_note_el.style.setProperty("left", posx+"px");
    }

    async place() {
        if (!this.holding_note_el || !this.holding_note) {
            return;
        }

        this.holding_note_el.classList.remove(...this.holding_classes);
        this.holding_note_el.classList.add(...this.pending_classes);
        
        this.button.disabled = false;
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