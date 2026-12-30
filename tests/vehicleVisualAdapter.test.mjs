import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { adaptVehicleVisual } from "../src/entities/vehicleVisualAdapter.js";

test("visual adapter uses configurable material roles without requiring Ferrari node names", () => {
    const template = new THREE.Group();
    const paint = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    const originalGlass = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), originalGlass);
    const unknown = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x333333 }));
    paint.name = "custom_paint";
    glass.name = "custom_glass";
    unknown.name = "custom_unknown";
    template.add(paint, glass, unknown);

    const materials = {
        paint: new THREE.MeshStandardMaterial({ color: 0xff0000 }),
        details: new THREE.MeshStandardMaterial({ color: 0x444444 }),
        rubber: new THREE.MeshStandardMaterial({ color: 0x000000 }),
        alloy: new THREE.MeshStandardMaterial({ color: 0xaaaaaa }),
        carbon: new THREE.MeshStandardMaterial({ color: 0x222222 }),
    };
    const brakeLights = [];
    const adapted = adaptVehicleVisual({
        THREE,
        template,
        materials,
        quality: "low",
        brakeLights,
        modelConfig: {
            scale: [2, 1, 1],
            orientation: [0, Math.PI / 2, 0],
            materialRoles: {
                paint: ["custom_paint"],
                glass: ["custom_glass"],
            },
        },
    });

    assert.equal(adapted.model.scale.x, 2);
    assert.equal(adapted.model.rotation.y, Math.PI / 2);
    assert.equal(adapted.body.material, materials.paint);
    assert.notEqual(adapted.model.getObjectByName("custom_glass").material, originalGlass);
    assert.equal(adapted.model.getObjectByName("custom_unknown").material.color.getHex(), 0x333333);
    assert.equal(brakeLights.length, 1);
});

test("visual adapter resolves OBJ material names and applies configured hidden objects and offsets", () => {
    const template = new THREE.Group();
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: 0x111111 }),
    );
    body.name = "body";
    body.material.name = "NEGRO_CUERPO";
    const background = new THREE.Group();
    background.name = "background";
    template.add(body, background);
    const materials = {
        paint: new THREE.MeshStandardMaterial({ color: 0xff0000 }),
        details: new THREE.MeshStandardMaterial({ color: 0x444444 }),
        rubber: new THREE.MeshStandardMaterial({ color: 0x000000 }),
        alloy: new THREE.MeshStandardMaterial({ color: 0xaaaaaa }),
        carbon: new THREE.MeshStandardMaterial({ color: 0x222222 }),
    };

    const adapted = adaptVehicleVisual({
        THREE,
        template,
        materials,
        quality: "low",
        brakeLights: [],
        modelConfig: {
            scale: 0.5,
            position: [1, 2, 3],
            hiddenObjects: ["background"],
            materialRoles: { paint: ["NEGRO_CUERPO"] },
        },
    });

    assert.equal(adapted.body.material, materials.paint);
    assert.equal(adapted.model.getObjectByName("background").visible, false);
    assert.deepEqual(adapted.model.position.toArray(), [1, 2, 3]);
});
