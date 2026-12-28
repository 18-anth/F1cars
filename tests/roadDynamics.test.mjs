import assert from "node:assert/strict";
import test from "node:test";
import { buildRacePace, WET_GRIP } from "../src/physics/roadDynamics.js";

const straight = { curvature: 0, bank: 0, grade: 0 };

test("rivals brake for a hairpin even when its approach crosses the finish line", () => {
    const circuit = Array(100).fill(straight);
    circuit[1] = { ...straight, curvature: 1 / 18 };
    const speeds = buildRacePace(circuit, 2, 1);
    assert.ok(speeds[98] > speeds[99] && speeds[99] > speeds[0] && speeds[0] > speeds[1]);
    const wet = buildRacePace(circuit, 2, WET_GRIP);
    assert.ok(wet[1] < speeds[1] && wet[99] < speeds[99]);
    circuit[99] = { ...straight, grade: -0.12 };
    assert.ok(buildRacePace(circuit, 2, 1)[99] < speeds[99]);
});

test("supportive banking helps on both left and right bends", () => {
    const bend = { ...straight, curvature: 1 / 25 };
    const flat = buildRacePace([bend], 1, 1)[0];
    const banked = buildRacePace([{ ...bend, bank: 0.15 }], 1, 1)[0];
    const mirrored = buildRacePace([{ ...bend, curvature: -bend.curvature, bank: -0.15 }], 1, 1)[0];
    assert.ok(banked > flat);
    assert.equal(banked, mirrored);
});
