import assert from "node:assert/strict";
import test from "node:test";
import { createVehicleModelRequestController } from "../src/entities/vehicleModelRequestController.js";

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}

function createHarness({ alive = () => true } = {}) {
    let selectedVehicleId = null;
    let visualModel = "procedural";
    const applied = [];
    const errors = [];
    const controller = createVehicleModelRequestController({
        getVehicleId: () => selectedVehicleId,
        applyModel: (model, modelConfig) => {
            visualModel = model;
            applied.push({ model, modelConfig });
        },
        isAlive: alive,
        onError: (error, vehicleId) => errors.push({ error, vehicleId }),
    });

    return {
        applied,
        errors,
        controller,
        get visualModel() {
            return visualModel;
        },
        select(vehicleId, promise) {
            selectedVehicleId = vehicleId;
            return controller.request(vehicleId, promise);
        },
    };
}

test("A -> B -> C keeps C when responses finish C -> A -> B", async () => {
    const harness = createHarness();
    const a = deferred();
    const b = deferred();
    const c = deferred();

    const requestA = harness.select("A", a.promise);
    const requestB = harness.select("B", b.promise);
    const requestC = harness.select("C", c.promise);

    c.resolve({ asset: { model: "C" }, modelConfig: "config-C" });
    await requestC;
    a.resolve({ asset: { model: "A" }, modelConfig: "config-A" });
    await requestA;
    b.resolve({ asset: { model: "B" }, modelConfig: "config-B" });
    await requestB;

    assert.deepEqual(harness.applied, [{ model: "C", modelConfig: "config-C" }]);
});

test("A does not overwrite B when A resolves after B", async () => {
    const harness = createHarness();
    const a = deferred();
    const b = deferred();

    const requestA = harness.select("A", a.promise);
    const requestB = harness.select("B", b.promise);

    b.resolve({ asset: { model: "B" }, modelConfig: null });
    await requestB;
    a.resolve({ asset: { model: "A" }, modelConfig: null });
    await requestA;

    assert.deepEqual(harness.applied, [{ model: "B", modelConfig: null }]);
});

test("an error from an obsolete load does not alter the current selection", async () => {
    const harness = createHarness();
    const a = deferred();
    const b = deferred();

    const requestA = harness.select("A", a.promise);
    const requestB = harness.select("B", b.promise);
    b.resolve({ asset: { model: "B" }, modelConfig: null });
    await requestB;

    a.reject(new Error("obsolete load failed"));
    await requestA;

    assert.deepEqual(harness.applied, [{ model: "B", modelConfig: null }]);
    assert.deepEqual(harness.errors, []);
});

test("an error from the current load is reported and preserves the current visual", async () => {
    const harness = createHarness();
    const current = deferred();

    const request = harness.select("current", current.promise);
    current.reject(new Error("current load failed"));
    await request;

    assert.deepEqual(harness.applied, []);
    assert.equal(harness.visualModel, "procedural");
    assert.equal(harness.errors.length, 1);
    assert.equal(harness.errors[0].vehicleId, "current");
    assert.equal(harness.errors[0].error.message, "current load failed");
});

test("an applyModel error preserves the previous visual and releases the failed handle", async () => {
    let selectedVehicleId = "old";
    let visualModel = "old-model";
    let released = 0;
    const controller = createVehicleModelRequestController({
        getVehicleId: () => selectedVehicleId,
        applyModel: () => {
            throw new Error("apply failed");
        },
        onError: () => {},
    });

    const handle = {
        asset: { model: "new-model" },
        modelConfig: null,
        release: () => { released++; },
    };
    const result = await controller.request("new", Promise.resolve(handle));

    assert.equal(result, false);
    assert.equal(visualModel, "old-model");
    assert.equal(selectedVehicleId, "old");
    assert.equal(released, 1);
});

test("destroying the player invalidates responses still in flight", async () => {
    const harness = createHarness();
    const pending = deferred();

    const request = harness.select("player", pending.promise);
    harness.controller.destroy();
    pending.resolve({ asset: { model: "late" }, modelConfig: null });
    await request;

    assert.deepEqual(harness.applied, []);
    assert.deepEqual(harness.errors, []);
});

test("initial rival loads retain each rival's requested vehicle", async () => {
    const rivalIds = ["supra", "gtr", "corolla", "supra"];
    const assetPromises = rivalIds.map((id, index) =>
        Promise.resolve({ asset: { model: `asset-${id}-${index}` }, modelConfig: null }));
    const rivals = rivalIds.map((id) => ({ vehicleId: id, model: null }));

    const loaded = await Promise.all(assetPromises);
    rivals.forEach((rival, index) => {
        rival.model = loaded[index].asset.model;
    });

    assert.deepEqual(rivals.map((rival) => rival.model), [
        "asset-supra-0",
        "asset-gtr-1",
        "asset-corolla-2",
        "asset-supra-3",
    ]);
});

test("invalidating a player selection does not interrupt a Ferrari asset used by rivals", async () => {
    const harness = createHarness();
    const sharedFerrari = deferred();
    const rivalModels = [];
    const rivalLoad = sharedFerrari.promise.then(({ asset }) => {
        rivalModels.push(asset.model);
        return asset;
    });

    const requestA = harness.select("A", sharedFerrari.promise);
    const requestFerrariRival = harness.select("B", sharedFerrari.promise);
    sharedFerrari.resolve({ asset: { model: "Ferrari" }, modelConfig: null });

    await Promise.all([requestA, requestFerrariRival, rivalLoad]);

    assert.deepEqual(harness.applied, [{ model: "Ferrari", modelConfig: null }]);
    assert.deepEqual(rivalModels, ["Ferrari"]);
});
