'use strict';
/* exported ColorEffectsGroup */

const {Adw, Gio, Gtk} = imports.gi;
const Me = imports.misc.extensionUtils.getCurrentExtension();

const Keys = Me.imports.lib.common.settingsKeys;
const {connectWhileAlive, schemaRange} = Me.imports.preferences.util;
const {switchRow} = Me.imports.preferences.switchRow;

const {COLOR_EFFECTS} = Keys;

const SCALE_WIDTH = 200;

// Arrow keys move a slider by a twentieth of its range, Page Up / Page Down
// by a fifth.
const STEPS = 20;
const PAGES = 5;

// GNOME's colour effects, the ones GNOME Settings shows under Accessibility
// → Zoom; changing them here changes them there too. They apply to the whole
// zoomed view: what's on screen, the cursor, the crosshairs and the badge.
var ColorEffectsGroup = class ColorEffectsGroup {
    constructor() {
        this._settings = new Gio.Settings({schema_id: Keys.MAGNIFIER_SCHEMA});
        this.group = new Adw.PreferencesGroup({
            title: 'Colour effects',
            description: 'Change the colours of the zoomed view',
        });

        this.group.add(switchRow(this._settings, COLOR_EFFECTS.INVERT, {
            title: 'Invert colours',
            subtitle: 'Light becomes dark and dark becomes light',
        }));

        this.group.add(this._channelsRow('Brightness', COLOR_EFFECTS.BRIGHTNESS, ['Darker', 'Normal', 'Brighter']));
        this.group.add(this._channelsRow('Contrast', COLOR_EFFECTS.CONTRAST, ['Less', 'Normal', 'More']));
        this.group.add(this._saturationRow());
    }

    // One slider for a red, green and blue key, as in GNOME Settings: it
    // shows red and sets all three. `labels` mark the low end, no change (0)
    // and the high end.
    _channelsRow(title, keys, labels) {
        const {row, adjustment} = this._scaleRow(title, schemaRange(this._settings, keys[0]), labels);

        const show = () => {
            adjustment.value = this._settings.get_double(keys[0]);
        };

        show();
        adjustment.connect('value-changed', () => {
            for (const key of keys)
                this._settings.set_double(key, adjustment.value);
        });

        connectWhileAlive(this._settings, `changed::${keys[0]}`, show, row);

        return row;
    }

    // Grey at the low end, full colour (no change) at the high end.
    _saturationRow() {
        const key = COLOR_EFFECTS.SATURATION;
        const range = schemaRange(this._settings, key);
        const {row, adjustment} = this._scaleRow('Colour', range, ['Grey', null, 'Full colour']);

        this._settings.bind(key, adjustment, 'value', Gio.SettingsBindFlags.DEFAULT);

        return row;
    }

    // A row with a slider over [min, max], marked with `labels` at min, the
    // middle (0, no change; null for no mark) and max.
    _scaleRow(title, [min, max], [low, middle, high]) {
        const span = max - min;

        const adjustment = new Gtk.Adjustment({
            lower: min,
            upper: max,
            step_increment: span / STEPS,
            page_increment: span / PAGES,
        });

        const scale = new Gtk.Scale({
            adjustment,
            draw_value: false,
            hexpand: true,
            width_request: SCALE_WIDTH,
            valign: Gtk.Align.CENTER,
        });

        scale.add_mark(min, Gtk.PositionType.BOTTOM, low);

        if (middle)
            scale.add_mark(0, Gtk.PositionType.BOTTOM, middle);

        scale.add_mark(max, Gtk.PositionType.BOTTOM, high);

        const row = new Adw.ActionRow({title});

        row.add_suffix(scale);

        return {row, adjustment};
    }
};
