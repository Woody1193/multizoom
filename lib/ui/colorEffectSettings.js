'use strict';
/* exported ColorEffectSettings */

const {Gio} = imports.gi;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const Keys = Me.imports.lib.common.settingsKeys;

const {COLOR_EFFECTS} = Keys;
const ALL_KEYS = Object.values(COLOR_EFFECTS).flat();

// GNOME's colour effect settings (shared with GNOME Settings), read in one
// place and reported when they change; applying them is ColorEffects'.
var ColorEffectSettings = class ColorEffectSettings {
    constructor() {
        this._gnome = new Gio.Settings({schema_id: Keys.MAGNIFIER_SCHEMA});
    }

    // The current values, as colorEffectRules.colorEffectsFrom takes them.
    read() {
        const gnome = this._gnome;

        return {
            invert: gnome.get_boolean(COLOR_EFFECTS.INVERT),
            saturation: gnome.get_double(COLOR_EFFECTS.SATURATION),
            brightness: COLOR_EFFECTS.BRIGHTNESS.map(key => gnome.get_double(key)),
            contrast: COLOR_EFFECTS.CONTRAST.map(key => gnome.get_double(key)),
        };
    }

    // Call onChange() whenever one of the colour keys changes, until
    // disconnect(owner). Only those keys: the crosshair keys share the schema.
    connect(onChange, owner) {
        this._gnome.connectObject(...ALL_KEYS.flatMap(key => [`changed::${key}`, onChange]), owner);
    }

    disconnect(owner) {
        this._gnome.disconnectObject(owner);
    }
};
