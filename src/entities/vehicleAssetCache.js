import { ResourceScope } from "../core/resourceScope.js";
import { loadVehicleModel } from "./vehicleModelLoader.js";

export class VehicleAssetCache {
    constructor({ decoderPath, loadAsset = loadVehicleModel }) {
        if (typeof decoderPath !== "string" || !decoderPath) {
            throw new TypeError("VehicleAssetCache requires a DRACO decoder path.");
        }
        this.decoderPath = decoderPath;
        this.loadAsset = loadAsset;
        this.entries = new Map();
        this.disposed = false;
    }

    async acquire(modelPath, modelUrl) {
        if (this.disposed) throw new Error("VehicleAssetCache has been disposed.");
        if (typeof modelPath !== "string" || !modelPath) throw new TypeError("modelPath must be a non-empty string.");

        let entry = this.entries.get(modelPath);
        if (!entry) {
            entry = {
                asset: null,
                closed: false,
                handles: new Set(),
                promise: null,
                resources: new ResourceScope(),
            };
            entry.promise = this.loadAsset({
                modelUrl: modelUrl || modelPath,
                decoderPath: this.decoderPath,
            }).then((asset) => {
                if (entry.closed || this.disposed) {
                    const resources = new ResourceScope();
                    resources.track(asset.scene);
                    resources.dispose();
                    throw new Error("Vehicle asset load completed after its cache entry was closed.");
                }
                entry.asset = asset;
                entry.resources.track(asset.scene);
                return asset;
            }).catch((error) => {
                if (this.entries.get(modelPath) === entry) this.entries.delete(modelPath);
                entry.closed = true;
                entry.resources.dispose();
                throw error;
            });
            this.entries.set(modelPath, entry);
        }

        let released = false;
        const handle = {
            asset: null,
            modelPath,
            release: () => {
                if (released) return;
                released = true;
                if (!entry.handles.delete(handle)) return;
                if (entry.handles.size === 0) {
                    entry.closed = true;
                    entry.resources.dispose();
                    if (this.entries.get(modelPath) === entry) this.entries.delete(modelPath);
                }
            },
        };
        entry.handles.add(handle);

        try {
            handle.asset = await entry.promise;
            if (released) throw new Error("Vehicle asset handle was released while loading.");
            return handle;
        } catch (error) {
            handle.release();
            throw error;
        }
    }

    clone(modelPath) {
        const entry = this.entries.get(modelPath);
        if (!entry?.asset) throw new Error(`Vehicle asset "${modelPath}" is not loaded.`);
        return entry.asset.model.clone(true);
    }

    release(modelPath) {
        const entry = this.entries.get(modelPath);
        const handle = entry?.handles.values().next().value;
        handle?.release();
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        for (const entry of this.entries.values()) {
            entry.closed = true;
            entry.resources.dispose();
            for (const handle of entry.handles) handle.asset = null;
        }
        this.entries.clear();
    }
}
