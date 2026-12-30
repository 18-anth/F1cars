import { loadVehicleModel } from "./vehicleModelLoader.js";

export async function loadFerrariVehicleAsset({ modelUrl, decoderPath }) {
    const asset = await loadVehicleModel({ modelUrl, decoderPath });
    const requiredMeshes = ["body", "glass", "trim", "rim_fl", "rim_fr", "rim_rl", "rim_rr"];
    const requiredWheels = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
    for (const name of requiredMeshes) {
        if (!asset.model.getObjectByName(name)?.isMesh) {
            throw new Error(`Ferrari GLB is missing required mesh "${name}".`);
        }
    }
    for (const name of requiredWheels) {
        if (!asset.model.getObjectByName(name)?.isObject3D) {
            throw new Error(`Ferrari GLB is missing required wheel "${name}".`);
        }
    }
    return asset;
}
