'use strict';
/* exported ScrollZoom */

const {Clutter, St} = imports.gi;
const Main = imports.ui.main;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const {ScrollSteps} = Me.imports.lib.input.scrollSteps;
const {guard} = Me.imports.lib.common.safety;

const SUPER = Clutter.ModifierType.MOD4_MASK;

// Zooming with Super+scroll.
//
// On X11 a scroll over an application window goes to that application, and
// the shell never sees it (why Mutter's own Super+scroll is Wayland-only).
// So while Super is held, an invisible cover over every monitor takes the
// pointer's events instead. A click on it is handed on (options.onPress), so
// Super+drag can still move windows.
var ScrollZoom = class ScrollZoom {
    // options.enabled(): whether Super+scroll zooms; read when Super goes down.
    // options.onStep(direction): zoom one step in (1) or out (-1).
    // options.onPress(event): a button press landed on the cover.
    // options.onError(e): called if handling an event fails.
    constructor({enabled, onStep, onPress, onError}) {
        this._enabled = enabled;
        this._onStep = onStep;
        this._onPress = onPress;
        this._steps = new ScrollSteps();
        this._held = false;
        this._raised = false;

        this._cover = new St.Widget({name: 'multizoom-scroll-cover', reactive: true});
        this._cover.connect('scroll-event', guard((_actor, event) => this._onScroll(event), onError));
        this._cover.connect('button-press-event', guard((_actor, event) => this._onButton(event), onError));
    }

    // The pointer's modifier mask changed (PointerWatch): raise the cover
    // when Super goes down, lower it when Super is let go. Only Super
    // counts: the mask also changes with the buttons, and a click that
    // dropped the cover keeps it down until Super is pressed again.
    setModifiers(modifiers) {
        const held = (modifiers & SUPER) !== 0;

        if (held === this._held)
            return;

        this._held = held;

        if (!held)
            this._lower();
        else if (this._enabled())
            this._raise();
    }

    destroy() {
        this._lower();
        this._cover.destroy();
        this._cover = null;
    }

    _raise() {
        this._cover.set_position(0, 0);
        this._cover.set_size(global.stage.width, global.stage.height);
        Main.layoutManager.addChrome(this._cover, {affectsInputRegion: true});
        this._raised = true;
    }

    _lower() {
        if (!this._raised)
            return;

        Main.layoutManager.removeChrome(this._cover);
        this._raised = false;
        this._steps.reset();
    }

    _onScroll(event) {
        const steps = this._stepsOf(event);
        const direction = Math.sign(steps);

        for (let i = 0; i < Math.abs(steps); i++)
            this._onStep(direction);

        return Clutter.EVENT_STOP;
    }

    // Whole zoom steps in a scroll event, positive to zoom in. On X11 each
    // wheel click comes twice, as a smooth scroll and as an up or down
    // marked as emulated; count only the first.
    _stepsOf(event) {
        if (event.is_pointer_emulated())
            return 0;

        switch (event.get_scroll_direction()) {
        case Clutter.ScrollDirection.SMOOTH:
            return this._steps.add(event.get_scroll_delta()[1]);
        case Clutter.ScrollDirection.UP:
            return 1;
        case Clutter.ScrollDirection.DOWN:
            return -1;
        default:
            return 0;
        }
    }

    // Drop the cover first, so the drag it starts reaches the windows.
    _onButton(event) {
        this._lower();
        this._onPress(event);

        return Clutter.EVENT_STOP;
    }
};
