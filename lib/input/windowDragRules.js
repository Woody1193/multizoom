'use strict';
/* exported BUTTON, DRAG, dragAction, resizeCorner */

// What a Super+click on the scroll cover was meant to do to the window under
// it, following GNOME's window settings (org.gnome.desktop.wm.preferences):
// the primary button moves it, and the right or middle button resizes it.
//
// No `gi` imports and no module imports, so it runs under plain `gjs`.

// Clutter's button numbers.
var BUTTON = {PRIMARY: 1, MIDDLE: 2, SECONDARY: 3};

var DRAG = {MOVE: 'move', RESIZE: 'resize'};

// The cover is only up while Super is held, so it stands in for Mutter's
// drag only when Super is the window-drag modifier.
const SUPER_MODIFIER = '<Super>';

// DRAG.MOVE, DRAG.RESIZE or null (the click does nothing) for `button`.
// prefs: {modifier, resizeWithRight}, GNOME's `mouse-button-modifier` and
// `resize-with-right-button`.
function dragAction(button, {modifier, resizeWithRight}) {
    if (modifier !== SUPER_MODIFIER)
        return null;

    if (button === BUTTON.PRIMARY)
        return DRAG.MOVE;

    const resizeButton = resizeWithRight ? BUTTON.SECONDARY : BUTTON.MIDDLE;

    return button === resizeButton ? DRAG.RESIZE : null;
}

// Which corner a resize from screen point (x, y) pulls, {north, west}: the
// one in the quarter of the window `rect` ({x, y, width, height}) clicked.
function resizeCorner(rect, x, y) {
    return {
        north: y < rect.y + rect.height / 2,
        west: x < rect.x + rect.width / 2,
    };
}
