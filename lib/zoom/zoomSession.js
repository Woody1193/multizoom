'use strict';
/* exported ZoomSession */

const {GLib, Meta} = imports.gi;
const Main = imports.ui.main;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const Viewport = Me.imports.lib.zoom.viewport;
const {Cursor} = Me.imports.lib.ui.cursor;
const {FocusWatch} = Me.imports.lib.input.focusWatch;
const {ShellFocusWatch} = Me.imports.lib.input.shellFocus;
const {MonitorSet} = Me.imports.lib.zoom.monitorSet;
const {PointerWatch} = Me.imports.lib.input.pointer;
const {ScreenshotHook} = Me.imports.lib.zoom.screenshotHook;
const {ScrollZoom} = Me.imports.lib.input.scrollZoom;
const {ZoomIndicator} = Me.imports.lib.ui.zoomIndicator;
const {guard, safely} = Me.imports.lib.common.safety;

const DESKTOP_HIDDEN = 0;
const DESKTOP_VISIBLE = 255;

// Focus and the text cursor take over once the pointer has been still this
// long, so they don't fight a mouse that is moving. GNOME's magnifier waits
// 1 s, which felt laggy when going from the mouse to typing; because both
// use the same mapping (Viewport.followPoint), a short wait is enough.
const POINTER_REST_US = 250_000;

// Whether a view move may glide (focus, text cursor, unlocking) or must keep
// up exactly (the pointer).
const SMOOTH = true;
const INSTANT = false;

// One period of zoom being on. The constructor takes over the screen;
// destroy() gives it back exactly as it was. If the constructor fails part
// way, it undoes what it did and rethrows.
//
// In between, it routes input to monitors: the pointer, focus, shortcuts and
// Super+scroll each decide which monitor they move. The monitors and views themselves
// are a MonitorSet.
var ZoomSession = class ZoomSession {
    // states: a MonitorStates, so zoom levels outlive the session.
    // idOf(monitor): the physical monitor's id, or null (MonitorIds.idOf).
    // options.smooth(): whether views may glide (settings).
    // options.crosshairSettings: a CrosshairSettings, for the crosshairs.
    // options.colorEffectSettings: a ColorEffectSettings, for the views'
    // colours.
    // options.zoomStep(), options.scrollZoom(): the zoom step, and whether
    // Super+scroll zooms (settings).
    // options.windowDrag: a WindowDrag, for Super+clicks while Super+scroll
    // is ready.
    // options.onError(e): called if anything inside fails later on.
    constructor(states, idOf, options) {
        this._cursor = null;
        this._monitors = null;
        this._indicator = null;
        this._pointer = null;
        this._scroll = null;
        this._focus = null;
        this._shellFocus = null;
        this._screenshots = null;
        this._unredirectDisabled = false;

        // Last known pointer: its monitor (-1 before the first report), its
        // screen position, and when it last moved (monotonic µs). Mutated in
        // place on the hot path.
        this._lastPointer = {index: -1, x: 0, y: 0, movedUs: 0};

        try {
            this._takeOverScreen(states, idOf, options);
        } catch (e) {
            this.destroy();
            throw e;
        }
    }

    // Zoom the monitor under the pointer one `step` in (direction 1) or out
    // (direction -1).
    stepZoom(step, direction) {
        const i = this._lastPointer.index;

        if (i < 0)
            return;

        const zoom = Viewport.stepZoom(this._monitors.states[i].zoom, step, direction);

        this._monitors.zoomTo(i, zoom, this._lastPointer);
        this._showPointer();
    }

    // Lock or unlock the view on the monitor under the pointer. Unlocking
    // makes it glide back to following the pointer straight away.
    toggleLock() {
        const i = this._lastPointer.index;

        if (i < 0)
            return;

        this._monitors.setLocked(i, !this._monitors.states[i].locked);
        this._glideToPointer();
    }

    unlockAll() {
        for (let i = 0; i < this._monitors.states.length; i++)
            this._monitors.setLocked(i, false);

        this._glideToPointer();
    }

    // Set the zoom of `state` from outside: a level changed in the
    // preferences window. Call refresh() afterwards to show it.
    setZoom(state, zoom) {
        this._monitors.setZoom(state, zoom);
    }

    // Rebuild from the monitor states: after Mutter told us which physical
    // monitor is where, so each gets its own state, or after the saved
    // levels changed.
    refresh() {
        this._onMonitorsChanged();
    }

    destroy() {
        this._stopWatchingInput();
        safely(() => this._screenshots?.destroy());
        safely(() => Main.layoutManager.disconnectObject(this));
        safely(() => Main.uiGroup.set_opacity(DESKTOP_VISIBLE));
        safely(() => this._monitors?.destroy());
        safely(() => this._cursor?.destroy());
        safely(() => this._indicator?.destroy());

        if (this._unredirectDisabled)
            safely(() => Meta.enable_unredirect_for_display(global.display));

        this._screenshots = null;
        this._monitors = null;
        this._cursor = null;
        this._indicator = null;
        this._unredirectDisabled = false;
    }

    _takeOverScreen(states, idOf, options) {
        const {onError} = options;

        // Full-screen windows normally bypass the compositor on X11 and would
        // then be missing from the zoomed copy.
        Meta.disable_unredirect_for_display(global.display);
        this._unredirectDisabled = true;

        this._cursor = new Cursor();
        this._indicator = new ZoomIndicator();
        this._monitors = new MonitorSet(states, idOf, this._cursor, options);
        Main.layoutManager.connectObject('monitors-changed', guard(() => this._onMonitorsChanged(), onError), this);

        // The views cover every monitor; don't also draw the desktop under them.
        // Screenshots see the desktop instead of the views.
        Main.uiGroup.set_opacity(DESKTOP_HIDDEN);
        this._screenshots = new ScreenshotHook(capturing => this._showDesktop(capturing), onError);

        this._watchInput(options);
    }

    // Show the desktop itself instead of the zoomed views, or the other way
    // round.
    _showDesktop(shown) {
        Main.uiGroup.set_opacity(shown ? DESKTOP_VISIBLE : DESKTOP_HIDDEN);
        this._monitors.setShown(!shown);
    }

    // Start following the pointer, Super+scroll and keyboard focus.
    _watchInput({zoomStep, scrollZoom, windowDrag, onError}) {
        this._scroll = new ScrollZoom({
            enabled: scrollZoom,
            onStep: direction => this.stepZoom(zoomStep(), direction),
            onPress: event => windowDrag.start(event),
            onError,
        });

        this._pointer = new PointerWatch(
            guard((x, y) => this._onPointer(x, y), onError),
            guard(modifiers => this._scroll.setModifiers(modifiers), onError));

        this._pointer.forceUpdate();

        this._focus = new FocusWatch(
            i => this._wantsFocus(i),
            (x, y) => this._onFocusPoint(x, y),
            onError);

        // GNOME Shell's own menus, overview and dialogs.
        this._shellFocus = new ShellFocusWatch((x, y) => this._onFocusPoint(x, y), onError);
    }

    _stopWatchingInput() {
        safely(() => this._shellFocus?.destroy());
        safely(() => this._focus?.destroy());
        safely(() => this._pointer?.destroy());
        safely(() => this._scroll?.destroy());

        this._shellFocus = null;
        this._focus = null;
        this._pointer = null;
        this._scroll = null;
    }

    _onMonitorsChanged() {
        this._monitors.rebuild();
        this._lastPointer.index = -1;
        this._pointer.forceUpdate();
    }

    // Hot path: runs on every pointer movement. Only updates numbers in
    // existing state objects and actor properties.
    _onPointer(x, y) {
        const i = this._monitors.indexAt(x, y);

        // In a gap between monitors.
        if (i < 0)
            return;

        // A fast flick can leave a monitor between two polls, short of the
        // edge it crossed. Following the exit point pins that view to the
        // edge, as a slow move would have.
        const left = this._lastPointer.index;

        if (left >= 0 && left !== i)
            this._monitors.follow(left, x, y, INSTANT);

        this._lastPointer.index = i;
        this._lastPointer.x = x;
        this._lastPointer.y = y;
        this._lastPointer.movedUs = GLib.get_monotonic_time();

        this._monitors.follow(i, x, y, INSTANT);
        this._showPointer();
    }

    // Follow the pointer where it is, gliding there (after unlocking).
    _glideToPointer() {
        const {index, x, y} = this._lastPointer;

        if (index < 0)
            return;

        this._monitors.follow(index, x, y, SMOOTH);
        this._showPointer();
    }

    // Cheap gate in front of the blocking AT-SPI lookups: is monitor i
    // allowed to follow focus right now?
    _wantsFocus(i) {
        const state = this._monitors.states[i];
        const pointerResting = GLib.get_monotonic_time() - this._lastPointer.movedUs >= POINTER_REST_US;

        return pointerResting && state !== undefined && Viewport.followsFocus(state);
    }

    // The focused widget or text cursor is at screen point (x, y), which may
    // be on a different monitor from its window.
    _onFocusPoint(x, y) {
        const i = this._monitors.indexAt(x, y);

        if (i < 0 || !this._wantsFocus(i))
            return;

        this._monitors.follow(i, x, y, SMOOTH);

        if (i === this._lastPointer.index)
            this._showPointer();
    }

    // Redraw the cursor and panel indicator for the pointer's monitor, after
    // its view moved or its state changed.
    _showPointer() {
        const {index, x, y} = this._lastPointer;

        this._indicator.show(this._monitors.states[index]);
        this._monitors.placeCursor(index, x, y);
    }
};
