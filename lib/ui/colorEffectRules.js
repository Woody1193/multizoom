'use strict';
/* exported colorEffectsFrom */

// GNOME's values for "unchanged": full colour, no brightness or contrast
// change.
const FULL_COLOR = 1;
const NO_CHANGE = 0;

// Which of GNOME's colour effects to switch on, and how strongly, for the
// colour settings in `values` ({invert, saturation, brightness, contrast};
// brightness and contrast are [red, green, blue]). The same rules as GNOME's
// magnifier (ui/magnifier.js, MagShaderEffects): an effect that would change
// nothing stays off, so the views cost nothing extra to draw. Pure, so it
// runs under plain `gjs` for the unit tests.
function colorEffectsFrom({invert, saturation, brightness, contrast}) {
    return {
        invert,
        desaturate: saturation !== FULL_COLOR,
        desaturateFactor: FULL_COLOR - saturation,
        adjust: [...brightness, ...contrast].some(v => v !== NO_CHANGE),
        brightness,
        contrast,
    };
}
