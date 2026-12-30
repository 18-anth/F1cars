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
                promise: null,
                owners: 0,
                asset: null,
                resources: new ResourceScope(),
            };
            entry.promise = this.loadAsset({
                modelUrl: modelUrl || modelPath,
                decoderPath: this.decoderPath,
            }).then((asset) => {
                entry.asset = asset;
                entry.resources.track(asset.scene);
                return asset;
            }).catch((error) => {
                this.entries.delete(modelPath);
                entry.resources.dispose();
                throw error;
            });
            this.entries.set(modelPath, entry);
        }

        entry.owners++;
        try {
            return await entry.promise;
        } catch (error) {
            entry.owners = Math.max(0, entry.owners - 1);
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
        if (!entry) return;
        entry.owners = Math.max(0, entry.owners - 1);
        if (entry.owners === 0) {
            entry.resources.dispose();
            this.entries.delete(modelPath);
        }
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        for (const entry of this.entries.values()) entry.resources.dispose();
        this.entries.clear();
    }
}
