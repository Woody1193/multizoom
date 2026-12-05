'use strict';
/* exported ShellFocusWatch */

const {Meta} = imports.gi;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const {PopLauncherHook} = Me.imports.lib.input.popLauncherHook;
const {guard} = Me.imports.lib.common.safety;

// Reports where keyboard focus goes inside GNOME Shell's own UI (top bar
// menus, the overview, system dialogs, Pop!_OS's launcher), as screen points.
//
// FocusWatch can't cover these: they belong to GNOME Shell itself, and an
// AT-SPI lookup from inside the shell into the shell would block waiting on
// itself. It doesn't need AT-SPI either: the shell's focused widget is the
// stage's key focus, and its position is known without asking anyone.
//
// onPoint(x, y): the centre of the focused widget, in screen pixels.
// onError(e): called if a handler fails.
var ShellFocusWatch = class ShellFocusWatch {
    constructor(onPoint, onError) {
        this._onPoint = onPoint;
        this._laterId = 0;
        this._target = null;

        // Focus often moves to a widget before it has been laid out (a menu
        // opening), so read its position just before the next redraw.
        this._report = guard(() => this._reportTarget(), onError);

        global.stage.connectObject('notify::key-focus',
            guard(() => this._follow(global.stage.key_focus), onError), this);

        // Pop's launcher highlights results without moving keyboard focus.
        this._popLauncher = new PopLauncherHook(widget => this._follow(widget), onError);
    }

    destroy() {
        this._popLauncher?.destroy();
        global.stage.disconnectObject(this);

        if (this._laterId) {
            Meta.later_remove(this._laterId);
            this._laterId = 0;
        }

        this._popLauncher = null;
        this._target = null;
        this._onPoint = null;
    }

    // Report `actor`'s position before the next redraw. Several changes in
    // one frame report only the last.
    _follow(actor) {
        this._target = actor;

        if (!this._laterId)
            this._laterId = Meta.later_add(Meta.LaterType.BEFORE_REDRAW, this._report);
    }

    _reportTarget() {
        const actor = this._target;

        this._laterId = 0;
        this._target = null;

        // No widget focused (null, or the stage itself): keyboard focus is
        // back in an application window, which FocusWatch follows.
        if (!actor || actor === global.stage || !actor.mapped)
            return false;

        const {origin, size} = actor.get_transformed_extents();

        // Not laid out yet (NaN), or a popup as big as the screen (the
        // Ctrl+Alt+Tab switcher): no point worth moving the view to.
        if (!Number.isFinite(origin.x + size.width) || coversScreen(size))
            return false;

        this._onPoint(origin.x + size.width / 2, origin.y + size.height / 2);

        return false;
    }
};

// Whether a widget of `size` is at least as big as the whole screen.
function coversScreen(size) {
    return size.width >= global.screen_width && size.height >= global.screen_height;
}
