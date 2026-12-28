import assert from "node:assert/strict";
import test from "node:test";
import { getDriveForces } from "../src/physics/vehiclePhysics.js";

test("brake input slows a forward-moving car", () => {
    assert.deepEqual(
        getDriveForces({ brake: true }, 12, 30, 38),
        { drive: 0, braking: 38, reversing: false },
    );
});

test("holding brake at a stop engages limited reverse drive", () => {
    assert.deepEqual(
        getDriveForces({ brake: true }, 0, 30, 38),
        { drive: -16.5, braking: 0, reversing: true },
    );
});

test("reverse drive remains engaged while backing up", () => {
    assert.deepEqual(
        getDriveForces({ brake: true }, -4, 30, 38),
        { drive: -16.5, braking: 0, reversing: true },
    );
});
