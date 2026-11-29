'use strict';

// Tests for lib/input/scrollSteps.js. Run all tests with `make test`.

const {ScrollSteps} = imports.lib.input.scrollSteps;
const {eq} = imports.tests.harness;

{
    const steps = new ScrollSteps();

    eq(steps.add(-1), 1, 'one wheel click up zooms in one step');
    eq(steps.add(1), -1, 'one wheel click down zooms out one step');
}

{
    const steps = new ScrollSteps();

    eq(steps.add(-0.4), 0, 'a part step does nothing yet');
    eq(steps.add(-0.4), 0, 'still short of a step');
    eq(steps.add(-0.4), 1, 'parts add up to a step');
    eq(steps.add(-0.9), 1, 'the remainder carries over');
}

{
    const steps = new ScrollSteps();

    steps.add(-0.9);
    eq(steps.add(0.5), 0, 'turning back drops the part step in the other direction');
    eq(steps.add(0.5), -1, 'and counts afresh');
}

{
    const steps = new ScrollSteps();

    steps.add(-0.9);
    steps.reset();
    eq(steps.add(-0.5), 0, 'reset forgets the part step');
}
