'use strict';
/* exported ScreenshotHook */

const {Meta, Shell} = imports.gi;

const {guard} = imports.misc.extensionUtils.getCurrentExtension().imports.lib.common.safety;

// Shell.Screenshot methods that paint the whole stage: the screenshot tool,
// the Print shortcuts, and the screenshot and colour-picker D-Bus calls
// apps use. screenshot_window paints only the window, so it's left alone.
//
// Each paints the stage again off screen. On X11 the first three do it in
// the stage's next `after-paint`; pick_color, and every method on Wayland,
// does it before returning.
const DEFERRED_ON_X11 = ['screenshot', 'screenshot_area', 'screenshot_stage_to_content'];
const IMMEDIATE = ['pick_color'];

// While it exists, screenshots are taken of the desktop itself: at 100%,
// the whole screen, without MultiZoom's views, cursor or crosshairs.
//
// It wraps those Shell.Screenshot methods and calls onCapture(true) just
// before each capture paints the stage and onCapture(false) straight after.
// Both happen before the next frame reaches the screen, so nothing flickers.
var ScreenshotHook = class ScreenshotHook {
    // onCapture(capturing): show the unzoomed desktop (true) or the zoomed
    // views again (false).
    // onError(e): called if onCapture fails.
    constructor(onCapture, onError) {
        this._onCapture = guard(onCapture, onError);
        this._depth = 0;
        this._patches = [];

        const deferred = !Meta.is_wayland_compositor();

        DEFERRED_ON_X11.forEach(name => this._patch(name, deferred));
        IMMEDIATE.forEach(name => this._patch(name, false));
    }

    // Put the methods back. One another extension wrapped after us stays
    // wrapped; ours then just passes calls through.
    destroy() {
        const proto = Shell.Screenshot.prototype;

        for (const {name, original, wrapper} of this._patches) {
            if (proto[name] === wrapper)
                proto[name] = original;
        }

        this._patches = [];
        this._onCapture = null;
    }

    _patch(name, deferred) {
        const proto = Shell.Screenshot.prototype;
        const original = proto[name];
        const hook = this;

        // The promise wrappers GNOME adds (Gio._promisify) call the C method
        // before returning, so it runs inside this call.
        const wrapper = function (...args) {
            if (!hook._onCapture)
                return original.apply(this, args);

            return deferred ? hook._nextPaint(this, original, args) : hook._now(this, original, args);
        };

        proto[name] = wrapper;
        this._patches.push({name, original, wrapper});
    }

    _now(shooter, original, args) {
        this._begin();

        try {
            return original.apply(shooter, args);
        } finally {
            this._end();
        }
    }

    // GNOME's capture handler is connected inside `original`. Ours, connected
    // before it, runs first; the one connected after (connect_after) runs
    // once it has painted.
    _nextPaint(shooter, original, args) {
        const stage = global.stage;

        const once = (connect, fn) => {
            const id = stage[connect]('after-paint', () => {
                stage.disconnect(id);
                fn();
            });
        };

        once('connect', () => this._begin());

        try {
            return original.apply(shooter, args);
        } finally {
            once('connect_after', () => this._end());
        }
    }

    // Captures can overlap (two apps at once); show the desktop until the
    // last one ends.
    _begin() {
        if (this._depth++ === 0)
            this._onCapture?.(true);
    }

    _end() {
        if (--this._depth === 0)
            this._onCapture?.(false);
    }
};
