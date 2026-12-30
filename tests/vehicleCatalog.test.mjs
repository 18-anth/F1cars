import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
    CAR_SPECS,
    getNextVehicleId,
    getVehicleDefinition,
    getVehicleDefinitions,
    getVehiclePhysicsProfile,
    validateVehicleDefinitions,
} from "../src/data/vehicleCatalog.js";
import { ResourceScope } from "../src/core/resourceScope.js";
import { disposeSharedCarResources } from "../src/entities/car.js";
import {
    createPlayerVehicle,
    createRivalVehicle,
    createVehicle,
} from "../src/entities/vehicleFactory.js";
import { VehicleAssetCache } from "../src/entities/vehicleAssetCache.js";

const expectedStats = {
    corolla: [76, 31, 1],
    gtr: [76, 31, 1],
    supra: [76, 31, 1],
    sport: [76, 31, 1],
    rally: [76, 31, 1],
    classic: [76, 31, 1],
    "iso-grifo": [76, 31, 1],
    "low-poly": [76, 31, 1],
};
const expectedColors = {
    corolla: 0x219780,
    gtr: 0x637283,
    supra: 0xca2025,
    sport: 0x05a9e8,
    rally: 0xff8b19,
    classic: 0xd83c35,
    "iso-grifo": 0x8795a1,
    "low-poly": 0x343a42,
};

test("catalog applies the Ferrari gameplay and material baseline to every vehicle", () => {
    const definitions = getVehicleDefinitions();
    assert.deepEqual(
        definitions.map(({ id }) => id),
        Object.keys(expectedStats),
    );
    assert.equal(new Set(definitions.map(({ id }) => id)).size, definitions.length);
    const sharedCustomizationFeatures = getVehicleDefinition("sport").customization.features;
    for (const [id, [max, acc, grip]] of Object.entries(expectedStats)) {
        const definition = getVehicleDefinition(id);
        assert.deepEqual(
            [
                definition.performance.max,
                definition.performance.acc,
                definition.performance.grip,
            ],
            [max, acc, grip],
        );
        assert.deepEqual(
            [CAR_SPECS[id].max, CAR_SPECS[id].acc, CAR_SPECS[id].grip],
            [max, acc, grip],
        );
        assert.equal(definition.color, expectedColors[id]);
        assert.equal(definition.physicsProfile, "default");
        assert.equal(definition.materialProfile, "sport");
        assert.equal(definition.customization.supported, true);
        assert.deepEqual(definition.customization.features, sharedCustomizationFeatures);
        const modelPaths = {
            sport: null,
            "iso-grifo": "models/CAR_iso_Grifo.obj",
            "low-poly": "models/low_poly_car_obj/low poly car obj.obj",
        };
        const expectedModelPath = Object.prototype.hasOwnProperty.call(modelPaths, id)
            ? modelPaths[id]
            : "models/ferrari.glb";
        assert.equal(definition.modelPath, expectedModelPath);
    }
    assert.equal(getVehicleDefinition("sport").modelConfig.scale, 1);
    assert.equal(
        getVehicleDefinition("sport").modelConfig.visualDimensions.length,
        4.52,
    );
    assert.equal(getVehicleDefinition("sport").modelConfig.wheelMounts.length, 4);
    assert.equal(
        getVehicleDefinition("sport").modelConfig.materialRoles.paint[0],
        "body",
    );
    for (const id of ["iso-grifo", "low-poly"]) {
        assert.deepEqual(getVehicleDefinition(id).modelConfig.orientation, [0, Math.PI, 0]);
    }
    assert.deepEqual(getVehiclePhysicsProfile("default"), {
        mass: 1180,
        wheelBase: 2.7,
        drag: 0.0022,
        rolling: 0.018,
        brake: 38,
    });
    assert.deepEqual(getVehiclePhysicsProfile("rally"), {
        mass: 1320,
        wheelBase: 2.8,
        drag: 0.0028,
        rolling: 0.022,
        brake: 35,
    });
    assert.deepEqual(getVehiclePhysicsProfile("classic"), {
        mass: 1080,
        wheelBase: 2.5,
        drag: 0.0032,
        rolling: 0.026,
        brake: 32,
    });
});

test("definition validation rejects duplicate IDs, invalid values, and incompatible assets", () => {
    const valid = {
        id: "test-car",
        name: "Test car",
        category: "sports",
        description: "Test definition",
        modelType: "gltf",
        modelPath: "models/test.glb",
        performance: { max: 10, acc: 2, grip: 1 },
        physicsProfile: "default",
        dimensions: { length: 4, width: 2, height: 1.5 },
        wheelPositions: [
            [-1, 0.4, -1],
            [1, 0.4, -1],
            [-1, 0.4, 1],
            [1, 0.4, 1],
        ],
        modelConfig: {
            orientation: [0, Math.PI, 0],
            scale: [1, 1, 1],
            visualDimensions: { length: 4, width: 2, height: 1.5 },
            wheelMounts: [
                [-1, 0.4, -1],
                [1, 0.4, -1],
                [-1, 0.4, 1],
                [1, 0.4, 1],
            ],
            materialRoles: { body: "paint", glass: "glass" },
            supportsCustomization: true,
            sharedResources: ["modelGeometry"],
        },
    };
    assert.equal(validateVehicleDefinitions([valid]), true);
    assert.throws(
        () => validateVehicleDefinitions([valid, { ...valid }]),
        /Duplicate vehicle ID/,
    );
    assert.throws(
        () => validateVehicleDefinitions([{ ...valid, category: "unknown" }]),
        /unsupported category/,
    );
    assert.throws(
        () =>
            validateVehicleDefinitions([{ ...valid, modelPath: "../outside.glb" }]),
        /safe relative asset path/,
    );
    assert.throws(
        () =>
            validateVehicleDefinitions([{ ...valid, modelPath: "models/car.obj" }]),
        /must reference a .glb or .gltf/,
    );
    assert.throws(
        () => validateVehicleDefinitions([{ ...valid, modelType: "obj", modelPath: "models/car.glb" }]),
        /must reference a .obj/,
    );
    assert.throws(
        () =>
            validateVehicleDefinitions([
                {
                    ...valid,
                    wheelPositions: [
                        [0, 0, 0],
                        [0, 0, 0],
                        [0, 0, 1],
                        [0, 0, -1],
                    ],
                },
            ]),
        /four distinct wheels/,
    );
    assert.throws(
        () =>
            validateVehicleDefinitions([
                {
                    ...valid,
                    performance: { max: Infinity, acc: 2, grip: 1 },
                },
            ]),
        /invalid performance value/,
    );
    assert.throws(
        () => validateVehicleDefinitions([{ ...valid, physicsProfile: "unknown" }]),
        /unknown physics profile/,
    );
    assert.throws(
        () =>
            validateVehicleDefinitions([{ ...valid, materialProfile: "unknown" }]),
        /unknown material profile/,
    );
});

test("catalog lookup and garage selection preserve the existing cycle", () => {
    assert.equal(getVehicleDefinition("sport").name, "Kukis GT");
    assert.throws(() => getVehicleDefinition("not-a-car"), /Unknown vehicle ID/);
    assert.equal(getNextVehicleId("sport", -1), "supra");
    assert.equal(getNextVehicleId("sport", 1), "rally");
    assert.equal(getNextVehicleId("classic", 1), "iso-grifo");
    assert.equal(getNextVehicleId("low-poly", 1), "corolla");
    assert.throws(() => getNextVehicleId("not-a-car"), /Unknown vehicle ID/);
});

test("factory constructs player, rivals, and a preview from catalog IDs", () => {
    const world = new THREE.Group();
    const player = createPlayerVehicle({
        THREE,
        world,
        vehicleId: "sport",
        quality: "low",
    });
    const rival = createRivalVehicle({
        THREE,
        world,
        vehicleId: "supra",
        color: 0x123456,
        quality: "low",
    });
    const preview = createVehicle({
        THREE,
        world,
        role: "preview",
        vehicleId: "corolla",
        quality: "low",
    });
    try {
        assert.equal(player.vehicleId, "sport");
        assert.equal(player.spec.name, "Kukis GT");
        assert.equal(player.root.parent, world);
        assert.equal(player.visual.parent, player.root);
        assert.equal(player.cockpit.parent, player.root);

        player.setType("rally");
        assert.equal(player.vehicleId, "rally");
        assert.equal(player.spec.grip, expectedStats.rally[2]);
        assert.equal(rival.vehicleId, "supra");
        assert.equal(rival.parent, world);
        rival.setType("gtr");
        assert.equal(rival.vehicleId, "gtr");
        assert.equal(preview.vehicleId, "corolla");
        assert.equal(preview.parent, world);
        assert.throws(() => player.setType("unknown"), /Unknown vehicle ID/);
    } finally {
        player.dispose();
        rival.dispose();
        preview.dispose();
        disposeSharedCarResources();
    }
});

test("factory-created vehicles share loaded GLB resources until the final owner releases them", () => {
    const scene = new THREE.Group();
    const model = new THREE.Group();
    model.name = "RootNode";
    scene.add(model);
    const sharedGeometry = new THREE.BoxGeometry(1, 1, 1);
    let sharedGeometryDisposals = 0;
    sharedGeometry.addEventListener("dispose", () => sharedGeometryDisposals++);
    const meshNames = [
        "body",
        "glass",
        "trim",
        "tire",
        "rim_fl",
        "rim_fr",
        "rim_rl",
        "rim_rr",
    ];
    for (const name of meshNames) {
        const mesh = new THREE.Mesh(
            sharedGeometry,
            new THREE.MeshStandardMaterial(),
        );
        mesh.name = name;
        model.add(mesh);
    }
    for (const name of ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]) {
        const wheel = new THREE.Group();
        wheel.name = name;
        model.add(wheel);
    }
    const assetScope = new ResourceScope().track(scene);
    const world = new THREE.Group();
    const player = createPlayerVehicle({
        THREE,
        world,
        vehicleId: "sport",
        vehicleModel: model,
        quality: "low",
    });
    const rival = createRivalVehicle({
        THREE,
        world,
        vehicleId: "gtr",
        color: 0x123456,
        vehicleModel: model,
        quality: "low",
    });

    try {
        player.dispose();
        assert.equal(sharedGeometryDisposals, 0);
        assetScope.dispose();
        assert.equal(sharedGeometryDisposals, 0);
        rival.dispose();
        assert.equal(sharedGeometryDisposals, 1);
    } finally {
        player.dispose();
        rival.dispose();
        assetScope.dispose();
        disposeSharedCarResources();
    }
});

test("asset cache deduplicates loads and retains resources until the final owner releases them", async () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    let disposals = 0;
    let loads = 0;
    geometry.addEventListener("dispose", () => disposals++);
    const cache = new VehicleAssetCache({
        decoderPath: "/draco/",
        loadAsset: async () => {
            loads++;
            const scene = new THREE.Group();
            scene.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()));
            return { model: scene, scene };
        },
    });

    const [firstHandle, secondHandle] = await Promise.all([
        cache.acquire("models/shared.glb", "/models/shared.glb"),
        cache.acquire("models/shared.glb", "/models/shared.glb"),
    ]);
    assert.equal(loads, 1);
    assert.equal(firstHandle.asset, secondHandle.asset);
    assert.equal(disposals, 0);
    firstHandle.release();
    assert.equal(disposals, 0);
    secondHandle.release();
    assert.equal(disposals, 1);
    cache.dispose();
});
