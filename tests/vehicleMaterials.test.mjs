import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { CAR_SPECS, createPlayerCar, createRivalCar, disposeSharedCarResources } from "../src/entities/car.js";
import { ResourceScope } from "../src/core/resourceScope.js";
import { clearVehicleMaterialCache, createVehicleMaterials } from "../src/materials/vehicleMaterials.js";
import { clearVehicleTextureCache, getVehicleTexture, VEHICLE_TEXTURE_SIZES } from "../src/materials/vehicleTextureLibrary.js";

const vehicleTypes = ["corolla", "gtr", "supra", "sport", "rally", "classic"];
const qualityLevels = ["low", "medium", "high"];

function auditVehicle(root) {
    let meshCount = 0;
    let hasGlazing = false;
    root.traverse((object) => {
        if (!object.isMesh) return;
        meshCount++;
        const { geometry, material } = object;
        const position = geometry.getAttribute("position");
        const uv = geometry.getAttribute("uv");
        assert.ok(uv, `${object.type} has no UV attribute`);
        assert.equal(uv.count, position.count, "UV count matches vertex count");
        for (let i = 0; i < uv.count; i++) {
            assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)), "UV coordinates are finite");
        }
        const indices = geometry.index;
        const vertexCount = indices ? indices.count : position.count;
        for (let i = 0; i + 2 < vertexCount; i += 3) {
            const a = indices ? indices.getX(i) : i;
            const b = indices ? indices.getX(i + 1) : i + 1;
            const c = indices ? indices.getX(i + 2) : i + 2;
            const area = Math.abs(
                (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a))
                - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a)),
            );
            assert.ok(area >= 1e-10, "UV triangle is not degenerate");
        }
        for (const entry of Array.isArray(material) ? material : [material]) {
            if (!entry) continue;
            hasGlazing ||= entry.transparent;
            if (entry.map) assert.equal(entry.map.colorSpace, THREE.SRGBColorSpace);
            for (const slot of ["normalMap", "roughnessMap", "metalnessMap"]) {
                if (entry[slot]) assert.equal(entry[slot].colorSpace, THREE.NoColorSpace);
            }
        }
    });
    assert.ok(meshCount > 0);
    assert.equal(hasGlazing, true, "glazing is transparent on each vehicle");
}

function recordTextures(root, seen) {
    root.traverse((object) => {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
            if (!material) continue;
            for (const slot of ["map", "normalMap", "roughnessMap", "metalnessMap"]) {
                const texture = material[slot];
                if (texture?.isTexture && !seen.has(texture)) {
                    seen.set(texture, 0);
                    texture.addEventListener("dispose", () => seen.set(texture, seen.get(texture) + 1));
                }
            }
        }
    });
}

function firstMeshAlbedo(root) {
    const mesh = root.children[0];
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    return material?.map;
}

function firstMeshMaterial(root) {
    const material = root.children[0].material;
    return Array.isArray(material) ? material[0] : material;
}

test("all vehicle UVs and PBR resources survive quality and model rebuilds", () => {
    const world = new THREE.Group();
    const player = createPlayerCar({ THREE, world, type: vehicleTypes[0], quality: "high" });
    const rivalTypes = ["gtr", "supra", "corolla"];
    const rivals = ["gtr", "supra", "corolla", "gtr"].map((type, index) =>
        createRivalCar({ THREE, world, type, color: 0x7799bb + index, quality: "high" }),
    );
    const vehicles = [player, ...rivals.map((mesh) => ({ visual: mesh.children[0], setType: mesh.setType, setQuality: mesh.setQuality, dispose: mesh.dispose }))];
    const disposedTextures = new Map();

    try {
        assert.equal(vehicles.length, 5);
        for (const type of vehicleTypes) {
            player.setType(type);
            for (const quality of qualityLevels) {
                player.setQuality(quality);
                auditVehicle(player.visual);
                recordTextures(player.visual, disposedTextures);
            }
        }
        for (const vehicle of vehicles.slice(1)) {
            for (const type of rivalTypes) {
                vehicle.setType(type);
                for (const quality of qualityLevels) {
                    vehicle.setQuality(quality);
                    auditVehicle(vehicle.visual);
                    recordTextures(vehicle.visual, disposedTextures);
                }
            }
        }

        const playerPaint = firstMeshAlbedo(player.visual);
        const rivalPaint = firstMeshAlbedo(rivals[0].children[0]);
        assert.equal(playerPaint, rivalPaint, "same-quality paint maps are shared between vehicles");
        assert.ok(disposedTextures.size > 0);

        const body = player.visual.children[0];
        const originalPositions = body.geometry.attributes.position.array.slice();
        player.showDamage(true, new THREE.Vector3());
        assert.equal(body.userData.dented, true);
        player.clearDamage();
        assert.equal(body.userData.dented, false);
        assert.deepEqual(body.geometry.attributes.position.array, originalPositions);

        for (const vehicle of vehicles) vehicle.dispose();
        for (const count of disposedTextures.values()) assert.equal(count, 0, "cached textures remain owned globally");
        const replacement = createPlayerCar({ THREE, world, type: "gtr", quality: "high" });
        auditVehicle(replacement.visual);
        recordTextures(replacement.visual, disposedTextures);
        replacement.dispose();
    } finally {
        for (const vehicle of vehicles) vehicle.dispose();
        disposeSharedCarResources();
    }
    for (const count of disposedTextures.values()) assert.equal(count, 1, "each shared texture is disposed once");
});

test("Ferrari model instances isolate damage and retain shared geometry until its final owner", () => {
    const scene = new THREE.Group();
    const model = new THREE.Group();
    model.name = "RootNode";
    scene.add(model);
    const geometries = new Map();
    const addMesh = (name) => {
        const geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
        geometries.set(name, geometry);
        const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
        mesh.name = name;
        model.add(mesh);
        return mesh;
    };
    const sourceBody = addMesh("body");
    addMesh("glass");
    addMesh("trim");
    addMesh("tire");
    for (const name of ["rim_fl", "rim_fr", "rim_rl", "rim_rr"]) addMesh(name);
    for (const name of ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]) {
        const wheel = new THREE.Group();
        wheel.name = name;
        model.add(wheel);
    }

    const disposalCounts = new Map();
    for (const geometry of geometries.values()) {
        disposalCounts.set(geometry, 0);
        geometry.addEventListener("dispose", () => {
            disposalCounts.set(geometry, disposalCounts.get(geometry) + 1);
        });
    }

    const assetResources = new ResourceScope().track(scene);
    const world = new THREE.Group();
    const player = createPlayerCar({ THREE, world, vehicleModel: model, quality: "high" });
    const rival = createRivalCar({ THREE, world, type: "gtr", color: 0x557799, vehicleModel: model, quality: "high" });
    let replacement;
    let isolatedBodyDisposals = 0;

    try {
        const playerBody = player.visual.getObjectByName("body");
        const rivalBody = rival.children[0].getObjectByName("body");
        assert.notEqual(playerBody.geometry, sourceBody.geometry, "player damage uses an isolated body geometry");
        assert.equal(rivalBody.geometry, sourceBody.geometry, "rivals share the source body geometry");

        const sharedGeometry = geometries.get("tire");
        const originalBodyPositions = playerBody.geometry.attributes.position.array.slice();
        player.showDamage(true, new THREE.Vector3());
        assert.equal(playerBody.userData.dented, true);
        assert.notDeepEqual(playerBody.geometry.attributes.position.array, originalBodyPositions);
        player.clearDamage();
        assert.deepEqual(playerBody.geometry.attributes.position.array, originalBodyPositions);
        assert.equal(disposalCounts.get(sharedGeometry), 0);

        const damagedBodyGeometry = playerBody.geometry;
        damagedBodyGeometry.addEventListener("dispose", () => isolatedBodyDisposals++);
        player.setQuality("medium");
        assert.equal(isolatedBodyDisposals, 1, "quality rebuild releases the replaced isolated geometry");
        player.setQuality("low");
        player.setQuality("high");

        player.dispose();
        assert.equal(disposalCounts.get(sharedGeometry), 0, "rival and asset still retain shared geometry");
        rival.dispose();
        assert.equal(disposalCounts.get(sharedGeometry), 0, "asset still retains shared geometry");

        replacement = createPlayerCar({ THREE, world, vehicleModel: model, quality: "high" });
        assetResources.dispose();
        assert.equal(disposalCounts.get(sharedGeometry), 0, "replacement still retains shared geometry");
        replacement.dispose();
        replacement = null;
        for (const count of disposalCounts.values()) assert.equal(count, 1, "each source geometry is released once");
    } finally {
        player.dispose();
        rival.dispose();
        replacement?.dispose();
        assetResources.dispose();
        disposeSharedCarResources();
    }
});

test("vehicle profiles preserve distinct finish while sharing common texture sets", () => {
    const textures = new Set();
    const materials = new Set();
    const trackTexture = (texture) => textures.add(texture);
    const trackMaterial = (material) => materials.add(material);
    const rally = createVehicleMaterials(THREE, {
        type: "rally",
        color: 0xff8b19,
        quality: "high",
        trackTexture,
        trackMaterial,
    });
    const gtr = createVehicleMaterials(THREE, {
        type: "gtr",
        color: 0x637283,
        quality: "high",
        trackTexture,
        trackMaterial,
    });

    try {
        assert.notEqual(rally.paint.roughness, gtr.paint.roughness);
        assert.notEqual(rally.paint.metalness, gtr.paint.metalness);
        assert.equal(rally.paint.map, gtr.paint.map);
        assert.equal(rally.carbon.map, gtr.carbon.map);
        assert.equal(rally.carbon, gtr.carbon);
        assert.equal(rally.rubber, gtr.rubber);
        assert.equal(rally.alloy, gtr.alloy);
    } finally {
        for (const material of new Set([...materials, rally.paint, gtr.paint])) material.dispose();
        for (const texture of textures) texture.dispose();
        clearVehicleMaterialCache();
        clearVehicleTextureCache();
    }
});

test("vehicle texture maps scale by quality without duplicating shared cache entries", () => {
    const tracked = new Set();
    const low = getVehicleTexture(THREE, "carbon", "normal", "low", (texture) => tracked.add(texture));
    const medium = getVehicleTexture(THREE, "carbon", "normal", "medium", (texture) => tracked.add(texture));
    const high = getVehicleTexture(THREE, "carbon", "normal", "high", (texture) => tracked.add(texture));
    try {
        assert.deepEqual([low.image.width, medium.image.width, high.image.width], [
            VEHICLE_TEXTURE_SIZES.low,
            VEHICLE_TEXTURE_SIZES.medium,
            VEHICLE_TEXTURE_SIZES.high,
        ]);
        assert.equal(getVehicleTexture(THREE, "carbon", "normal", "high", (texture) => tracked.add(texture)), high);
        assert.equal(tracked.size, 3);
        assert.equal(high.colorSpace, THREE.NoColorSpace);
    } finally {
        for (const texture of tracked) texture.dispose();
        clearVehicleTextureCache();
    }
});

function fakeCanvasContext() {
    return {
        clearRect() { },
        fillRect() { },
        beginPath() { },
        moveTo() { },
        lineTo() { },
        closePath() { },
        fill() { },
        strokeText() { },
        fillText() { },
        save() { },
        restore() { },
        translate() { },
        scale() { },
    };
}

test("customization changes materials in place and isolates vinyl/resource lifetimes", () => {
    const previousDocument = globalThis.document;
    const context = fakeCanvasContext();
    globalThis.document = {
        createElement() {
            return { width: 0, height: 0, getContext: () => context };
        },
    };
    const world = new THREE.Group();
    const player = createPlayerCar({ THREE, world, quality: "high" });
    const rivals = ["gtr", "supra", "corolla", "gtr"].map((type, index) =>
        createRivalCar({ THREE, world, type, color: 0x557799 + index, quality: "high" }),
    );
    const vehicles = [player, ...rivals];
    let firstVinylDisposals = 0;
    let secondVinylDisposals = 0;

    try {
        assert.equal(vehicles.length, 5);
        const originalGeometry = player.visual.children[0].geometry;
        player.setCustomization({
            primaryColor: "#00aa44",
            secondaryColor: "#ffffff",
            finish: "matte",
            carbonFiber: false,
            wheelColor: 0x112233,
            vinyl: {
                number: "27",
                stripes: true,
                pattern: "speed",
                logo: "KUKIS",
                primaryColor: "#ffffff",
                secondaryColor: "#00aa44",
            },
        });

        test("setTypeAndModel keeps the previous vehicle when visual preparation fails", () => {
            const world = new THREE.Group();
            const player = createPlayerCar({
                THREE,
                world,
                type: "sport",
                quality: "high",
            });
            const previousVehicleId = player.vehicleId;
            const previousChildren = player.visual.children.length;

            assert.throws(
                () => player.setTypeAndModel("gtr", {
                    clone() {
                        throw new Error("invalid model");
                    },
                }),
                /invalid model/,
            );
            assert.equal(player.vehicleId, previousVehicleId);
            assert.equal(player.visual.children.length, previousChildren);
            player.dispose();
        });
        assert.equal(player.visual.children[0].geometry, originalGeometry, "customization does not rebuild vehicle geometry");
        const paint = firstMeshMaterial(player.visual);
        const firstVinyl = paint.userData.vehicleVinylTexture;
        firstVinyl.addEventListener("dispose", () => firstVinylDisposals++);
        assert.equal(paint.color.getHex(), 0x00aa44);
        assert.equal(paint.roughness, 0.76);
        assert.equal(paint.iridescence, 0);
        assert.equal(firstVinyl.image.width, 1024);
        assert.throws(() => player.setCustomization({ finish: "chrome" }), RangeError);
        assert.throws(() => player.setCustomization({ vinyl: { pattern: "camouflage" } }), RangeError);
        assert.equal(player.customization.finish, "matte", "invalid patches do not partially apply");

        const second = rivals[0];
        second.setCustomization({ vinyl: { number: "88", pattern: "checkerboard" }, finish: "pearl" });
        const secondPaintMesh = second.children[0].children.find((object) => {
            const material = Array.isArray(object.material) ? object.material[0] : object.material;
            return object.isMesh && material?.userData.finishDefaults;
        });
        const secondPaint = Array.isArray(secondPaintMesh.material) ? secondPaintMesh.material[0] : secondPaintMesh.material;
        const secondVinyl = secondPaint.userData.vehicleVinylTexture;
        secondVinyl.addEventListener("dispose", () => secondVinylDisposals++);
        assert.notEqual(firstVinyl, secondVinyl, "custom vinyl textures are not shared between vehicles");

        player.setCustomization({ primaryColor: "#2255cc" });
        assert.equal(paint.userData.vehicleVinylTexture, firstVinyl, "paint-only changes reuse the active decal texture");
        assert.equal(firstVinylDisposals, 0);
        player.setCustomization({ vinyl: null });
        assert.equal(firstVinylDisposals, 1, "replaced vinyl is released after its shader stops using it");
        assert.equal(secondVinylDisposals, 0, "changing one vehicle does not release another vehicle's texture");

        const previousQuality = firstMeshMaterial(player.visual).userData.quality;
        assert.equal(previousQuality, "high");
        player.setCustomization({ finish: "pearl", carbonFiber: true, wheelColor: 0x8899aa });
        const alloyMaterials = new Set();
        player.visual.traverse((object) => {
            if (object.isMesh && object.material?.color?.getHex() === 0x8899aa) alloyMaterials.add(object.material);
        });
        assert.ok(alloyMaterials.size > 0, "rim material takes the requested color");
        player.setCustomization({ vinyl: { number: "42" } });
        const vinylBeforeRebuild = firstMeshMaterial(player.visual).userData.vehicleVinylTexture;
        let rebuiltVinylDisposals = 0;
        vinylBeforeRebuild.addEventListener("dispose", () => rebuiltVinylDisposals++);
        player.setType("gtr");
        player.setQuality("medium");
        assert.equal(player.customization.finish, "pearl", "finish survives type and quality rebuilds");
        assert.equal(firstMeshMaterial(player.visual).userData.quality, "medium");
        assert.equal(player.customization.vinyl.number, "42", "vinyl design survives model and quality changes");
        assert.notEqual(firstMeshMaterial(player.visual).userData.vehicleVinylTexture, vinylBeforeRebuild);
        assert.equal(rebuiltVinylDisposals, 1, "rebuilding releases the replaced vinyl texture");
        player.resetCustomization();
        assert.equal(player.customization.primaryColor, CAR_SPECS.gtr.color);
        assert.equal(player.customization.vinyl, null);

        player.dispose();
        for (const rival of rivals) rival.dispose();
        assert.equal(secondVinylDisposals, 1, "vinyl belongs to the vehicle that created it");
    } finally {
        player.dispose();
        for (const rival of rivals) rival.dispose();
        disposeSharedCarResources();
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
    }
});
