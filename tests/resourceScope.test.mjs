import assert from "node:assert/strict";
import test from "node:test";
import { ResourceScope } from "../src/core/resourceScope.js";

function resource(properties = {}) {
    return {
        disposeCount: 0,
        dispose() { this.disposeCount++; },
        ...properties,
    };
}

test("shared geometries, materials, and maps dispose after their final scope", () => {
    const texture = resource({ isTexture: true });
    const material = resource({ isMaterial: true, map: texture });
    const geometry = resource({ isBufferGeometry: true });
    const first = new ResourceScope().trackGeometry(geometry).trackMaterial(material);
    const second = new ResourceScope().trackGeometry(geometry).trackMaterial(material);

    first.dispose();
    first.dispose();
    assert.equal(texture.disposeCount, 0);
    assert.equal(material.disposeCount, 0);
    assert.equal(geometry.disposeCount, 0);

    second.dispose();
    assert.equal(texture.disposeCount, 1);
    assert.equal(material.disposeCount, 1);
    assert.equal(geometry.disposeCount, 1);
});

test("shared texture slots are deduplicated within one scope", () => {
    const texture = resource({ isTexture: true });
    const first = resource({ isMaterial: true, map: texture });
    const second = resource({ isMaterial: true, normalMap: texture });
    const scope = new ResourceScope().track([first, second]);

    scope.dispose();
    assert.equal(first.disposeCount, 1);
    assert.equal(second.disposeCount, 1);
    assert.equal(texture.disposeCount, 1);
});

test("a render target remains alive while tracked materials borrow its texture", () => {
    const texture = resource({ isTexture: true });
    const target = resource({
        isWebGLRenderTarget: true,
        texture,
        dispose() {
            this.disposeCount++;
            texture.dispose();
        },
    });
    const environment = new ResourceScope().trackRenderTarget(target);
    const vehicle = new ResourceScope().trackMaterial(resource({ isMaterial: true, envMap: texture }));

    environment.dispose();
    assert.equal(target.disposeCount, 0);
    assert.equal(texture.disposeCount, 0);

    vehicle.dispose();
    assert.equal(target.disposeCount, 1);
    assert.equal(texture.disposeCount, 1);
});

test("shared disposable helpers are released once after their final scope", () => {
    const generator = resource();
    const first = new ResourceScope().trackDisposable(generator);
    const second = new ResourceScope().trackDisposable(generator);

    first.dispose();
    assert.equal(generator.disposeCount, 0);
    second.dispose();
    assert.equal(generator.disposeCount, 1);
});
