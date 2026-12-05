'use strict';

// Tests for lib/ui/colorEffectRules.js. Run all tests with `make test`.

const {colorEffectsFrom} = imports.lib.ui.colorEffectRules;
const {eq} = imports.tests.harness;

const UNCHANGED = [0, 0, 0];

// GNOME's defaults: every effect off.
const defaults = colorEffectsFrom({invert: false, saturation: 1, brightness: UNCHANGED, contrast: UNCHANGED});

eq(defaults.invert, false, 'defaults: no inversion');
eq(defaults.desaturate, false, 'defaults: full colour needs no desaturation');
eq(defaults.adjust, false, 'defaults: no brightness or contrast change');

eq(colorEffectsFrom({invert: true, saturation: 1, brightness: UNCHANGED, contrast: UNCHANGED}).invert, true,
    'invert is passed through');

// Saturation 0.25 keeps a quarter of the colour: desaturate by 0.75.
const greyish = colorEffectsFrom({invert: false, saturation: 0.25, brightness: UNCHANGED, contrast: UNCHANGED});

eq(greyish.desaturate, true, 'less than full colour desaturates');
eq(greyish.desaturateFactor, 0.75, 'desaturation is what saturation leaves out');

// Any one channel of brightness or contrast switches the adjustment on, and
// the values reach it unchanged.
const brighter = colorEffectsFrom({invert: false, saturation: 1, brightness: [0, 0.2, 0], contrast: UNCHANGED});

eq(brighter.adjust, true, 'a brightness change on one channel adjusts');
eq(brighter.brightness.join(), '0,0.2,0', 'brightness passed through');

const contrasty = colorEffectsFrom({invert: false, saturation: 1, brightness: UNCHANGED, contrast: [0, 0, -0.3]});

eq(contrasty.adjust, true, 'a contrast change on one channel adjusts');
eq(contrasty.contrast.join(), '0,0,-0.3', 'contrast passed through');
