'use strict';

// Tests for lib/input/windowDragRules.js. Run all tests with `make test`.

const {BUTTON, DRAG, dragAction, resizeCorner} = imports.lib.input.windowDragRules;
const {eq} = imports.tests.harness;

const rightResizes = {modifier: '<Super>', resizeWithRight: true};
const middleResizes = {modifier: '<Super>', resizeWithRight: false};

eq(dragAction(BUTTON.PRIMARY, rightResizes), DRAG.MOVE, 'primary button moves');
eq(dragAction(BUTTON.SECONDARY, rightResizes), DRAG.RESIZE, 'right button resizes when set to');
eq(dragAction(BUTTON.MIDDLE, rightResizes), null, 'middle button does nothing then');
eq(dragAction(BUTTON.MIDDLE, middleResizes), DRAG.RESIZE, 'middle button resizes by default');
eq(dragAction(BUTTON.SECONDARY, middleResizes), null, 'right button does nothing then');
eq(dragAction(BUTTON.PRIMARY, {modifier: '<Alt>', resizeWithRight: true}), null,
    'no drag when Super is not the window-drag modifier');

const cornerText = ({north, west}) => `${north ? 'n' : 's'}${west ? 'w' : 'e'}`;
const rect = {x: 100, y: 200, width: 400, height: 300};

eq(cornerText(resizeCorner(rect, 150, 250)), 'nw', 'top-left quarter pulls the top-left corner');
eq(cornerText(resizeCorner(rect, 450, 250)), 'ne', 'top-right quarter');
eq(cornerText(resizeCorner(rect, 150, 450)), 'sw', 'bottom-left quarter');
eq(cornerText(resizeCorner(rect, 450, 450)), 'se', 'bottom-right quarter');
