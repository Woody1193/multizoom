'use strict';
/* exported WindowDrag */

const {Gio, Meta} = imports.gi;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const Keys = Me.imports.lib.common.settingsKeys;
const {DRAG, dragAction, resizeCorner} = Me.imports.lib.input.windowDragRules;

// Starts the window move or resize a Super+click would have started, for a
// click that landed on the scroll cover instead of the window under it.
// Mutter does the dragging itself, so tiling still sees it.
var WindowDrag = class WindowDrag {
    constructor() {
        this._wm = new Gio.Settings({schema_id: Keys.WM_SCHEMA});
    }

    // event: the cover's button press.
    start(event) {
        const button = event.get_button();

        const action = dragAction(button, {
            modifier: this._wm.get_string(Keys.WM.MOUSE_BUTTON_MODIFIER),
            resizeWithRight: this._wm.get_boolean(Keys.WM.RESIZE_WITH_RIGHT_BUTTON),
        });

        const [x, y] = event.get_coords();
        const window = action ? windowAt(x, y) : null;

        if (!window || !(action === DRAG.MOVE ? window.allows_move() : window.allows_resize()))
            return;

        const op = action === DRAG.MOVE ? Meta.GrabOp.MOVING : resizeOp(resizeCorner(window.get_frame_rect(), x, y));
        const time = event.get_time();

        // Mutter raises and focuses a window on Super+click too.
        window.activate(time);
        global.display.begin_grab_op(window, op, false, true, button, 0, time, Math.round(x), Math.round(y));
    }
};

// The topmost window at screen point (x, y) on the current workspace, or
// null.
function windowAt(x, y) {
    const workspace = global.workspace_manager.get_active_workspace();
    const actors = global.get_window_actors();

    for (let i = actors.length - 1; i >= 0; i--) {
        const window = actors[i].meta_window;
        const r = window.get_frame_rect();
        const shown = window.showing_on_its_workspace() && window.located_on_workspace(workspace);

        if (shown && x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)
            return window;
    }

    return null;
}

function resizeOp({north, west}) {
    if (north)
        return west ? Meta.GrabOp.RESIZING_NW : Meta.GrabOp.RESIZING_NE;

    return west ? Meta.GrabOp.RESIZING_SW : Meta.GrabOp.RESIZING_SE;
}
