import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { VehicleAssetCache } from "../src/entities/vehicleAssetCache.js";

function createAsset() {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial();
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(geometry, material));
    return { asset: { model: scene, scene, animations: [] }, geometry, material };
}

test("two consumers share one load and retain independent handles", async () => {
    let loads = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            loads++;
            return createAsset().asset;
        },
    });
    const [first, second] = await Promise.all([
        cache.acquire("shared", "/shared"),
        cache.acquire("shared", "/shared"),
    ]);
    assert.equal(loads, 1);
    assert.equal(first.asset, second.asset);
    first.release();
    assert.equal(cache.entries.get("shared").handles.size, 1);
    second.release();
    assert.equal(cache.entries.has("shared"), false);
});

test("duplicate handle release does not affect another consumer", async () => {
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => createAsset().asset,
    });
    const first = await cache.acquire("shared");
    const second = await cache.acquire("shared");
    first.release();
    first.release();
    assert.equal(cache.entries.get("shared").handles.size, 1);
    second.release();
});

test("release of the last consumer disposes the asset once", async () => {
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            const geometry = new THREE.BoxGeometry();
            geometry.addEventListener("dispose", () => disposals++);
            const scene = new THREE.Group();
            scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
            return { model: scene, scene, animations: [] };
        },
    });
    const first = await cache.acquire("shared");
    const second = await cache.acquire("shared");
    first.release();
    assert.equal(disposals, 0);
    second.release();
    assert.equal(disposals, 1);
    second.release();
    assert.equal(disposals, 1);
});

test("load error removes the entry and permits a retry", async () => {
    let loads = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            loads++;
            if (loads === 1) throw new Error("failed");
            return createAsset().asset;
        },
    });
    await assert.rejects(cache.acquire("shared"), /failed/);
    assert.equal(cache.entries.has("shared"), false);
    const handle = await cache.acquire("shared");
    assert.equal(loads, 2);
    handle.release();
});

test("releasing while loading closes the entry safely", async () => {
    let resolveLoad;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: () => new Promise((resolve) => { resolveLoad = resolve; }),
    });
    const pending = cache.acquire("shared");
    await Promise.resolve();
    assert.equal(cache.entries.get("shared").handles.size, 1);
    cache.release("shared");
    assert.equal(cache.entries.has("shared"), false);
    resolveLoad(createAsset().asset);
    await assert.rejects(pending, /cache entry was closed/);
});

test("cache dispose during loading releases a later asset", async () => {
    let resolveLoad;
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: () => new Promise((resolve) => { resolveLoad = resolve; }),
    });
    const pending = cache.acquire("shared");
    await Promise.resolve();
    cache.dispose();
    const geometry = new THREE.BoxGeometry();
    geometry.addEventListener("dispose", () => disposals++);
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
    resolveLoad({ model: scene, scene, animations: [] });
    await assert.rejects(pending, /cache entry was closed/);
    assert.equal(disposals, 1);
    await assert.rejects(cache.acquire("shared"), /disposed/);
});

test("a destroyed consumer cannot retain an asset that resolves later", async () => {
    let resolveLoad;
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: () => new Promise((resolve) => { resolveLoad = resolve; }),
    });
    const pending = cache.acquire("shared");
    await Promise.resolve();
    cache.release("shared");
    const geometry = new THREE.BoxGeometry();
    geometry.addEventListener("dispose", () => disposals++);
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
    resolveLoad({ model: scene, scene, animations: [] });
    await assert.rejects(pending, /cache entry was closed/);
    assert.equal(disposals, 1);
});

test("cache disposal cannot produce negative ownership", async () => {
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => createAsset().asset,
    });
    const handle = await cache.acquire("shared");
    cache.dispose();
    handle.release();
    handle.release();
    assert.equal(cache.entries.size, 0);
});

test("shared Ferrari survives until the last of three consumers releases", async () => {
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            const geometry = new THREE.BoxGeometry();
            geometry.addEventListener("dispose", () => disposals++);
            const scene = new THREE.Group();
            scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
            return { model: scene, scene, animations: [] };
        },
    });
    const player = await cache.acquire("ferrari");
    const rivalOne = await cache.acquire("ferrari");
    const rivalTwo = await cache.acquire("ferrari");
    player.release();
    rivalOne.release();
    assert.equal(disposals, 0);
    rivalTwo.release();
    assert.equal(disposals, 1);
});

test("dispose is idempotent even with released handles", async () => {
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            const geometry = new THREE.BoxGeometry();
            geometry.addEventListener("dispose", () => disposals++);
            const scene = new THREE.Group();
            scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
            return { model: scene, scene, animations: [] };
        },
    });
    const handle = await cache.acquire("shared");
    handle.release();
    cache.dispose();
    cache.dispose();
    assert.equal(disposals, 1);
});

test("a released handle rejects asset access while a live handle remains valid", async () => {
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => createAsset().asset,
    });
    const first = await cache.acquire("shared");
    const second = await cache.acquire("shared");
    const liveAsset = second.asset;

    first.release();
    assert.throws(() => first.asset, /released/);
    assert.equal(second.asset, liveAsset);
    second.release();
});

test("a completed preload is reused without a second load", async () => {
    let loads = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            loads++;
            return createAsset().asset;
        },
    });
    const preload = cache.preload("shared");
    await preload.ready;
    const handle = await cache.acquire("shared");

    assert.equal(loads, 1);
    assert.equal(cache.entries.get("shared").preloads.size, 1);
    assert.equal(handle.asset.model, cache.entries.get("shared").asset.model);
    preload.release();
    handle.release();
    assert.equal(cache.entries.has("shared"), false);
});

test("releasing a preload explicitly removes an unused entry", async () => {
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => createAsset().asset,
    });
    const preload = cache.preload("shared");
    await preload.ready;
    preload.release();
    preload.release();

    assert.equal(cache.entries.has("shared"), false);
});

test("dispose releases pending preloads and invalidates their late assets", async () => {
    let resolveLoad;
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: () => new Promise((resolve) => { resolveLoad = resolve; }),
    });
    const preload = cache.preload("shared");
    cache.dispose();

    const geometry = new THREE.BoxGeometry();
    geometry.addEventListener("dispose", () => disposals++);
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
    resolveLoad({ model: scene, scene, animations: [] });
    await assert.rejects(preload.ready, /cache entry was closed/);
    assert.equal(disposals, 1);
    assert.equal(cache.entries.size, 0);
});

test("five independent consumers share one Ferrari load until the last release", async () => {
    let loads = 0;
    let disposals = 0;
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            loads++;
            const geometry = new THREE.BoxGeometry();
            geometry.addEventListener("dispose", () => disposals++);
            const scene = new THREE.Group();
            scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
            return { model: scene, scene, animations: [] };
        },
    });
    const handles = await Promise.all(
        Array.from({ length: 5 }, () => cache.acquire("ferrari")),
    );

    assert.equal(loads, 1);
    assert.equal(new Set(handles.map((handle) => handle.asset)).size, 1);
    handles.slice(0, 4).forEach((handle) => handle.release());
    assert.equal(disposals, 0);
    handles[4].release();
    assert.equal(disposals, 1);
});
