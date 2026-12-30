import { ResourceScope } from "../core/resourceScope.js";
import { loadVehicleModel } from "./vehicleModelLoader.js";

export class VehicleAssetCache {
    constructor({ decoderPath, loadAsset = loadVehicleModel, diagnostics = false }) {
        if (typeof decoderPath !== "string" || !decoderPath) {
            throw new TypeError("VehicleAssetCache requires a DRACO decoder path.");
        }
        this.decoderPath = decoderPath;
        this.loadAsset = loadAsset;
        this.entries = new Map();
        this.disposed = false;
        this.diagnosticsEnabled = diagnostics === true;
        this.diagnostics = {
            loadsByModelPath: new Map(),
            assetsReleased: 0,
            loadErrors: 0,
            applicationErrors: 0,
        };
    }

    ensureEntry(modelPath, modelUrl) {
        let entry = this.entries.get(modelPath);
        if (!entry) {
            entry = {
                asset: null,
                closed: false,
                handles: new Set(),
                preloads: new Set(),
                promise: null,
                resources: new ResourceScope(),
            };
            const loads = this.diagnostics.loadsByModelPath.get(modelPath) || 0;
            this.diagnostics.loadsByModelPath.set(modelPath, loads + 1);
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
                this.diagnostics.loadErrors++;
                if (this.entries.get(modelPath) === entry) this.entries.delete(modelPath);
                entry.closed = true;
                entry.resources.dispose();
                throw error;
            });
            this.entries.set(modelPath, entry);
        }
        return entry;
    }

    closeEntryIfUnused(modelPath, entry) {
        if (entry.closed || entry.handles.size || entry.preloads.size) return;
        entry.closed = true;
        entry.resources.dispose();
        if (entry.asset) this.diagnostics.assetsReleased++;
        if (this.entries.get(modelPath) === entry) this.entries.delete(modelPath);
    }

    preload(modelPath, modelUrl) {
        if (this.disposed) throw new Error("VehicleAssetCache has been disposed.");
        if (typeof modelPath !== "string" || !modelPath) throw new TypeError("modelPath must be a non-empty string.");

        const entry = this.ensureEntry(modelPath, modelUrl);
        const token = {};
        let released = false;
        entry.preloads.add(token);
        const release = () => {
            if (released) return;
            released = true;
            if (!entry.preloads.delete(token)) return;
            this.closeEntryIfUnused(modelPath, entry);
        };
        return {
            ready: entry.promise,
            release,
        };
    }

    async acquire(modelPath, modelUrl) {
        if (this.disposed) throw new Error("VehicleAssetCache has been disposed.");
        if (typeof modelPath !== "string" || !modelPath) throw new TypeError("modelPath must be a non-empty string.");

        const entry = this.ensureEntry(modelPath, modelUrl);

        let released = false;
        const handle = {
            modelPath,
            release: () => {
                if (released) return;
                released = true;
                if (!entry.handles.delete(handle)) return;
                this.closeEntryIfUnused(modelPath, entry);
            },
        };
        Object.defineProperty(handle, "asset", {
            enumerable: true,
            get: () => {
                if (released) throw new Error(`Vehicle asset handle for "${modelPath}" was released.`);
                if (entry.closed) throw new Error(`Vehicle asset handle for "${modelPath}" is invalid.`);
                if (!entry.asset) throw new Error(`Vehicle asset handle for "${modelPath}" is not ready.`);
                return entry.asset;
            },
        });
        entry.handles.add(handle);

        try {
            await entry.promise;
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
            if (entry.asset) this.diagnostics.assetsReleased++;
        }
        this.entries.clear();
    }

    getDiagnostics() {
        if (!this.diagnosticsEnabled) return null;
        return {
            activeHandlesByModel: Object.fromEntries(
                [...this.entries.entries()].map(([path, entry]) => [path, entry.handles.size]),
            ),
            activePreloads: [...this.entries.values()].reduce((count, entry) => count + entry.preloads.size, 0),
            cacheEntries: this.entries.size,
            loadsInProgress: [...this.entries.values()].filter((entry) => !entry.asset && !entry.closed).length,
            loadsByModelPath: Object.fromEntries(this.diagnostics.loadsByModelPath),
            assetsReleased: this.diagnostics.assetsReleased,
            loadErrors: this.diagnostics.loadErrors,
            applicationErrors: this.diagnostics.applicationErrors,
            disposed: this.disposed,
        };
    }
}
