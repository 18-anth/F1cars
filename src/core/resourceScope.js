const textureSlots = [
    "map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap",
    "bumpMap", "alphaMap", "displacementMap", "envMap", "lightMap", "specularMap",
    "gradientMap", "clearcoatMap", "clearcoatRoughnessMap", "clearcoatNormalMap",
    "sheenColorMap", "sheenRoughnessMap", "transmissionMap", "thicknessMap",
    "specularIntensityMap", "specularColorMap", "anisotropyMap", "iridescenceMap",
    "iridescenceThicknessMap",
];

const referenceCounts = new WeakMap();
const renderTargetReferences = new WeakMap();
const renderTargetsByTexture = new WeakMap();

function retain(resource) {
    referenceCounts.set(resource, (referenceCounts.get(resource) || 0) + 1);
}

function release(resource) {
    const references = referenceCounts.get(resource);
    if (!references) return false;
    if (references > 1) {
        referenceCounts.set(resource, references - 1);
        return false;
    }
    referenceCounts.delete(resource);
    resource.dispose();
    return true;
}

function releaseTexture(texture) {
    const references = referenceCounts.get(texture);
    if (!references) return;
    if (references > 1) {
        referenceCounts.set(texture, references - 1);
        return;
    }
    referenceCounts.delete(texture);
    const targetRecord = renderTargetsByTexture.get(texture);
    if (targetRecord?.owners === 0) {
        renderTargetsByTexture.delete(texture);
        renderTargetReferences.delete(targetRecord.target);
        targetRecord.target.dispose();
    } else {
        texture.dispose();
    }
}

export class ResourceScope {
    constructor() {
        this.geometries = new Set();
        this.materials = new Set();
        this.textures = new Set();
        this.renderTargets = new Set();
        this.disposables = new Set();
        this.disposed = false;
    }

    track(resource) {
        if (this.disposed) throw new Error("Cannot track resources in a disposed ResourceScope.");
        if (resource == null) return this;
        if (Array.isArray(resource)) {
            for (const item of resource) this.track(item);
        } else if (resource.isObject3D) {
            resource.traverse((object) => {
                if (object.geometry) this.trackGeometry(object.geometry);
                if (Array.isArray(object.material)) {
                    for (const material of object.material) this.trackMaterial(material);
                } else if (object.material) {
                    this.trackMaterial(object.material);
                }
            });
        } else if (resource.isBufferGeometry) {
            this.trackGeometry(resource);
        } else if (resource.isMaterial) {
            this.trackMaterial(resource);
        } else if (resource.isTexture) {
            this.trackTexture(resource);
        } else if (resource.isWebGLRenderTarget || resource.isWebGLCubeRenderTarget) {
            this.trackRenderTarget(resource);
        } else {
            throw new TypeError("ResourceScope only accepts supported Three.js resources.");
        }
        return this;
    }

    trackGeometry(geometry) {
        if (this.disposed) throw new Error("Cannot track resources in a disposed ResourceScope.");
        if (!geometry?.isBufferGeometry) throw new TypeError("ResourceScope.trackGeometry requires a Three.js BufferGeometry.");
        if (!this.geometries.has(geometry)) {
            this.geometries.add(geometry);
            retain(geometry);
        }
        return this;
    }

    trackMaterial(material) {
        if (this.disposed) throw new Error("Cannot track resources in a disposed ResourceScope.");
        if (!material?.isMaterial) throw new TypeError("ResourceScope.trackMaterial requires a Three.js material.");
        if (!this.materials.has(material)) {
            this.materials.add(material);
            retain(material);
        }
        for (const slot of textureSlots) {
            const texture = material[slot];
            if (texture?.isTexture) this.trackTexture(texture);
        }
        return this;
    }

    trackTexture(texture) {
        if (this.disposed) throw new Error("Cannot track resources in a disposed ResourceScope.");
        if (!texture?.isTexture) throw new TypeError("ResourceScope.trackTexture requires a Three.js texture.");
        if (!this.textures.has(texture)) {
            this.textures.add(texture);
            retain(texture);
        }
        return this;
    }

    trackRenderTarget(target) {
        if (this.disposed) throw new Error("Cannot track resources in a disposed ResourceScope.");
        if (!target?.isWebGLRenderTarget && !target?.isWebGLCubeRenderTarget) {
            throw new TypeError("ResourceScope.trackRenderTarget requires a Three.js render target.");
        }
        if (!this.renderTargets.has(target)) {
            const texture = target.texture;
            const existingTarget = texture?.isTexture && renderTargetsByTexture.get(texture);
            if (existingTarget && existingTarget.target !== target) {
                throw new Error("A render-target texture cannot be owned by multiple render targets.");
            }
            this.renderTargets.add(target);
            let record = renderTargetReferences.get(target);
            if (!record) {
                record = { target, owners: 0 };
                renderTargetReferences.set(target, record);
                if (texture?.isTexture) renderTargetsByTexture.set(texture, record);
            }
            record.owners++;
            if (target.texture?.isTexture) this.trackTexture(target.texture);
        }
        return this;
    }

    trackDisposable(resource) {
        if (this.disposed) throw new Error("Cannot track resources in a disposed ResourceScope.");
        if (!resource || typeof resource.dispose !== "function") {
            throw new TypeError("ResourceScope.trackDisposable requires an owned resource with dispose().");
        }
        if (!this.disposables.has(resource)) {
            this.disposables.add(resource);
            retain(resource);
        }
        return this;
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        for (const target of this.renderTargets) {
            const record = renderTargetReferences.get(target);
            if (record) record.owners--;
        }
        for (const material of this.materials) release(material);
        for (const geometry of this.geometries) release(geometry);
        for (const texture of this.textures) releaseTexture(texture);
        for (const resource of this.disposables) release(resource);
        this.materials.clear();
        this.geometries.clear();
        this.textures.clear();
        this.renderTargets.clear();
        this.disposables.clear();
    }
}
