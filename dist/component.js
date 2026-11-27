import { post, TIMEOUT_MS } from "./api.js";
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
export function in_rect(posx, posy, width, height, rect) {
    return (posx >= rect.x && posx + width <= rect.x + rect.w &&
        posy >= rect.y && posy + height <= rect.y + rect.h);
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
    logical_offset_x;
    logical_offset_y;
    scale_x;
    scale_y;
    constructor(logical_w, logical_h, real_w, real_h, logical_offset_x, logical_offset_y) {
        this.logical_offset_x = logical_offset_x;
        this.logical_offset_y = logical_offset_y;
        this.scale_x = real_w / logical_w;
        this.scale_y = real_h / logical_h;
    }
    scale_vec_logical(logical_x, logical_y) {
        return [logical_x * this.scale_x, logical_y * this.scale_y];
    }
    scale_vec_real(real_x, real_y) {
        return [real_x / this.scale_x, real_y / this.scale_y];
    }
    scale_logical(rect_logical) {
        return new_rect(...this.scale_vec_logical(rect_logical.x, rect_logical.y), ...this.scale_vec_logical(rect_logical.w, rect_logical.h));
    }
    scale_real(rect_real) {
        return new_rect(...this.scale_vec_real(rect_real.x, rect_real.y), ...this.scale_vec_real(rect_real.w, rect_real.h));
    }
    project_pos_logical(logical_x, logical_y) {
        logical_x -= this.logical_offset_x;
        logical_y -= this.logical_offset_y;
        return this.scale_vec_logical(logical_x, logical_y);
    }
    project_pos_real(real_x, real_y) {
        let [logical_x, logical_y] = this.scale_vec_real(real_x, real_y);
        logical_x += this.logical_offset_x;
        logical_y += this.logical_offset_y;
        return [logical_x, logical_y];
    }
    project_logical(rect_logical) {
        const crect_logical = { ...rect_logical };
        crect_logical.x -= this.logical_offset_x;
        crect_logical.y -= this.logical_offset_y;
        return this.scale_logical(crect_logical);
    }
    project_real(rect_real) {
        const rect_logical = this.scale_real(rect_real);
        rect_logical.x += this.logical_offset_x;
        rect_logical.y += this.logical_offset_y;
        return rect_logical;
    }
}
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
    blacklist_zones;
    rotation_sens;
    notewitdth;
    noteheight;
    z_index;
    notes;
    holding_note_el = null;
    holding_note = null;
    rotation = 0;
    whitelist_zones;
    constructor(viewport, board, button, create_note, holding_classes, cannot_place_classes, pending_classes, placed_classes, rejected_classes, whitelist_zones, // IN REAL
    blacklist_zones = [], // IN REAL
    rotation_sens = 15, notewitdth = 100, // IN LOGICAL
    noteheight = 100, // IN LOGICAL
    z_index = 0) {
        this.viewport = viewport;
        this.board = board;
        this.button = button;
        this.create_note = create_note;
        this.holding_classes = holding_classes;
        this.cannot_place_classes = cannot_place_classes;
        this.pending_classes = pending_classes;
        this.placed_classes = placed_classes;
        this.rejected_classes = rejected_classes;
        this.blacklist_zones = blacklist_zones;
        this.rotation_sens = rotation_sens;
        this.notewitdth = notewitdth;
        this.noteheight = noteheight;
        this.z_index = z_index;
        if (whitelist_zones) {
            this.whitelist_zones = whitelist_zones;
        }
        else {
            const bound = board.getBoundingClientRect();
            this.whitelist_zones = [bound_to_rect(bound)];
        }
        this.notes = [];
    }
    release(remove = false) {
        if (remove && this.holding_note_el) {
            this.holding_note_el.remove();
        }
        this.holding_note_el = null;
        this.holding_note = null;
        this.rotation = 0;
        this.button.disabled = false;
    }
    hand_note(note, posx, posy) {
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
    update_rot(mdelta) {
        if (!this.holding_note_el) {
            return;
        }
        this.rotation += -mdelta * this.rotation_sens;
        this.holding_note_el.style.setProperty("--rotation", this.rotation + "deg");
    }
    can_place(posx, posy, w, h) {
        return (this.whitelist_zones.map((rect) => in_rect(posx, posy, w, h, rect)).some(Boolean) &&
            !this.blacklist_zones.map((rect) => in_rect(posx, posy, w, h, rect)).some(Boolean));
    }
    update_pos(x, y) {
        const note_rect = new_rect(x, y, this.notewitdth, this.noteheight);
        const real_note_rect = this.viewport.scale_real(note_rect);
        const [posx, posy, w, h] = [real_note_rect.x, real_note_rect.y, real_note_rect.w, real_note_rect.h];
        if (!this.holding_note_el) {
            return;
        }
        if (this.can_place(posx, posy, w, h)) {
            this.holding_note_el.classList.remove(...this.cannot_place_classes);
        }
        else {
            this.holding_note_el.classList.add(...this.cannot_place_classes);
        }
        this.holding_note_el.style.setProperty("top", posy + "px");
        this.holding_note_el.style.setProperty("left", posx + "px");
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
        const timeout_id = setTimeout(() => { controller.abort(); }, TIMEOUT_MS);
        try {
            const posres = await post(this.holding_note, controller);
            this.holding_note_el.classList.add(...(posres === 2 /* POST_RESULT.Rejected */ ? this.rejected_classes : this.placed_classes));
        }
        catch (err) {
            console.error(err);
            this.holding_note_el.classList.add(...this.placed_classes);
        }
        finally {
            this.holding_note_el.classList.remove(...this.pending_classes);
            clearTimeout(timeout_id);
            this.release();
        }
    }
}
