'use strict';
/* exported ColorEffects */

const {Clutter, Shell} = imports.gi;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const {colorEffectsFrom} = Me.imports.lib.ui.colorEffectRules;
const {guard} = Me.imports.lib.common.safety;

// GNOME's colour effects (invert, brightness and contrast, desaturate) on
// every view, drawn from a ColorEffectSettings and updated when it changes.
// The same three effects, in the same order, as GNOME's magnifier
// (ui/magnifier.js, MagShaderEffects). They apply to a whole view: its
// content, the drawn cursor, the crosshairs and the badge.
var ColorEffects = class ColorEffects {
    // settings: a ColorEffectSettings, what to apply.
    // onError(e): called if applying changed settings fails.
    constructor(settings, onError) {
        this._settings = settings;

        // One {invert, adjust, desaturate} set of effects per view.
        this._sets = [];

        // Read the settings before connecting anything, so a constructor
        // that throws here leaves no handler behind.
        this._wanted = colorEffectsFrom(settings.read());
        settings.connect(guard(() => this._update(), onError), this);
    }

    // Put the effects on a view's actor. They go when the actor is
    // destroyed; call forget() then.
    attach(actor) {
        const set = {
            invert: new Shell.InvertLightnessEffect(),
            adjust: new Clutter.BrightnessContrastEffect(),
            desaturate: new Clutter.DesaturateEffect(),
        };

        actor.add_effect(set.invert);
        actor.add_effect(set.adjust);
        actor.add_effect(set.desaturate);
        this._sets.push(set);
        this._apply(set);
    }

    // The views were destroyed, and their effects with them.
    forget() {
        this._sets = [];
    }

    destroy() {
        this._settings.disconnect(this);
        this._sets = [];
    }

    _update() {
        this._wanted = colorEffectsFrom(this._settings.read());

        for (const set of this._sets)
            this._apply(set);
    }

    // An effect that would change nothing is switched off, so it costs no
    // extra drawing pass.
    _apply({invert, adjust, desaturate}) {
        const wanted = this._wanted;

        invert.enabled = wanted.invert;
        adjust.set_brightness_full(...wanted.brightness);
        adjust.set_contrast_full(...wanted.contrast);
        adjust.enabled = wanted.adjust;
        desaturate.factor = wanted.desaturateFactor;
        desaturate.enabled = wanted.desaturate;
    }
};
