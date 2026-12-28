import assert from "node:assert/strict";
import test from "node:test";
import { QualityManager } from "../src/config/quality.js";

function stubGlobal(name, value) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    return () => {
        if (previous) Object.defineProperty(globalThis, name, previous);
        else delete globalThis[name];
    };
}

test("same-level applications update track settings without signaling a vehicle rebuild", () => {
    const restoreStorage = stubGlobal("localStorage", {
        getItem: () => "medium",
        setItem() {},
    });
    const restoreDocument = stubGlobal("document", { body: { dataset: {} } });
    const restorePixelRatio = stubGlobal("devicePixelRatio", 1);
    try {
        const callbacks = [];
        const renderer = { shadowMap: {}, setPixelRatio() {} };
        const sun = { shadow: { mapSize: { set() {} } } };
        const rain = { geometry: { setDrawRange() {} } };
        const puddles = {};
        const world = { traverse() {} };
        const manager = new QualityManager({
            renderer,
            sun,
            world,
            rain,
            puddles,
            getWeather: () => "sun",
            onLevelChange: (_level, _mode, _preset, levelChanged) => callbacks.push(levelChanged),
        });

        manager.applyLevel("medium");
        manager.applyLevel("high");
        manager.setTrack({ world, rain, puddles });

        assert.deepEqual(callbacks, [false, true, false]);
        assert.equal(manager.level, "high");
    } finally {
        restorePixelRatio();
        restoreDocument();
        restoreStorage();
    }
});
