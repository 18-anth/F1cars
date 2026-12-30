import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { groundVehicle } from "../src/physics/contact.js";

test("vehicles without wheel pivots sit at the track height instead of world zero", () => {
    const root = new THREE.Group();
    root.position.set(12, 0, -8);
    const track = {
        heightAt(x, z, t) {
            assert.equal(x, 12);
            assert.equal(z, -8);
            assert.equal(t, 0.4);
            return 3.75;
        },
    };

    groundVehicle(root, [], track, 0.4, Math.PI / 3, -1);

    assert.equal(root.position.y, 3.75);
    assert.equal(root.rotation.y, Math.PI / 3);
    assert.equal(root.rotation.x, 0);
    assert.equal(root.rotation.z, 0);
});
