'use strict';
/* exported ScrollSteps */

// Turns scrolling into whole zoom steps. A mouse wheel click is one step; a
// touchpad or smooth wheel sends fractions, which add up until they make a
// whole step. Scrolling up (negative delta) zooms in.
//
// No `gi` imports and no module imports, so it runs under plain `gjs`.
var ScrollSteps = class ScrollSteps {
    constructor() {
        this._pending = 0;
    }

    // A smooth scroll of `dy` wheel clicks (down is positive). Returns the
    // whole steps to zoom: positive in, negative out, usually 0.
    add(dy) {
        // Turning back starts afresh, so a reversal acts at once.
        if (Math.sign(-dy) !== Math.sign(this._pending))
            this._pending = 0;

        this._pending -= dy;

        const steps = Math.trunc(this._pending);

        this._pending -= steps;

        return steps;
    }

    // Forget any part step, e.g. when Super is let go.
    reset() {
        this._pending = 0;
    }
};
