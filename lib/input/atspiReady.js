'use strict';
/* exported atspiReady */

const {Atspi} = imports.gi;
const Main = imports.ui.main;

// Whether AT-SPI may be used in this shell without crashing it.
//
// libatspi connects to the accessibility bus once, in the first
// Atspi.init() of the process. If that connection failed (the bus wasn't
// running, or its address was stale), every later call that needs the bus,
// such as EventListener.register(), aborts the whole shell: a fatal
// g_error, not an exception JavaScript can catch. Atspi.init() can't tell
// us afterwards: it returns 0 on success, 2 on failure, and 1 on every later
// call either way. A bus that dies after a good start is harmless; calls
// then just throw.
//
// So the result of that first init must be known. GNOME's magnifier keeps
// it: each of its trackers (ui/focusCaretTracker.js) records whether its own
// init returned 0. Let the first one do the init, so it holds the answer
// and the built-in magnifier's focus tracking keeps working after MultiZoom
// ran. Without that tracker, fall back to our own first init.
function atspiReady() {
    const tracker = gnomeTracker();

    return tracker ? tracker._initAtspi() : ownInit();
}

// GNOME 42's first zoom region's FocusCaretTracker, or null if that private
// API is missing.
function gnomeTracker() {
    const tracker = Main.magnifier?._zoomRegions?.[0]?._focusCaretTracker;

    return typeof tracker?._initAtspi === 'function' ? tracker : null;
}

// The result of our first init in this process. 1 on that first call means
// someone else connected first, and how that went is unknown: unsafe.
let ownResult = null;

function ownInit() {
    const result = Atspi.init();

    if (ownResult === null)
        ownResult = result === 0;

    return ownResult;
}
