'use strict';
/* exported PopLauncherHook */

const Main = imports.ui.main;
const ExtensionUtils = imports.misc.extensionUtils;
const Me = ExtensionUtils.getCurrentExtension();

const {guard} = Me.imports.lib.common.safety;

const POP_SHELL_UUID = 'pop-shell@system76.com';

// Reports the result Pop!_OS's launcher (Pop Shell, Super on Pop!_OS)
// highlights. Its search box keeps keyboard focus while the arrow keys move a
// highlight through the results, so ShellFocusWatch alone never sees it move.
//
// It wraps Pop Shell's Search.highlight_selected(): Pop's own method always
// runs first and its result is returned unchanged; only then is the
// highlighted widget reported. If Pop Shell isn't installed and enabled, or
// no longer has that method, this does nothing. Pop Shell may be enabled
// after zoom starts, so it also waits for that.
var PopLauncherHook = class PopLauncherHook {
    // onSelect(widget): the launcher highlighted `widget` (an St widget).
    // onError(e): called if a handler fails.
    constructor(onSelect, onError) {
        // Runs inside Pop's method: a failure of ours must never reach Pop.
        this._onSelect = guard(onSelect, onError);
        this._proto = null;
        this._original = null;
        this._wrapper = null;

        if (this._install())
            return;

        Main.extensionManager.connectObject('extension-state-changed', guard((_manager, extension) => {
            if (extension.uuid === POP_SHELL_UUID && this._install())
                Main.extensionManager.disconnectObject(this);
        }, onError), this);
    }

    // Put Pop's method back. If something wrapped it after us, ours stays in
    // its chain but only passes calls through.
    destroy() {
        Main.extensionManager.disconnectObject(this);

        if (this._wrapper && this._proto.highlight_selected === this._wrapper)
            this._proto.highlight_selected = this._original;

        this._onSelect = null;
        this._proto = null;
    }

    // Wrap Pop's method if it's there. Returns whether it was.
    _install() {
        const proto = searchPrototype();

        if (typeof proto?.highlight_selected !== 'function')
            return false;

        const original = proto.highlight_selected;
        const hook = this;

        this._wrapper = function (...args) {
            const result = original.apply(this, args);

            hook._report(this);

            return result;
        };

        this._proto = proto;
        this._original = original;
        proto.highlight_selected = this._wrapper;

        return true;
    }

    _report(search) {
        const widget = search.widgets?.[search.active_id];

        if (widget)
            this._onSelect?.(widget);
    }
};

// Pop Shell's Search.prototype, or null.
function searchPrototype() {
    try {
        return enabledPopShell()?.imports.search?.Search?.prototype ?? null;
    } catch (e) {
        log(`[multizoom] couldn't find Pop Shell's launcher: ${e.message}`);

        return null;
    }
}

// Pop Shell's extension object if it's enabled, or null. Only an enabled Pop
// Shell is looked at, so a disabled one's code is never loaded by us.
function enabledPopShell() {
    const pop = Main.extensionManager.lookup(POP_SHELL_UUID);

    return pop?.state === ExtensionUtils.ExtensionState.ENABLED ? pop : null;
}
