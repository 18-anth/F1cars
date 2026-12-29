import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const requiredMeshes = ["body", "glass", "trim", "rim_fl", "rim_fr", "rim_rl", "rim_rr"];
const requiredWheels = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];

export async function loadFerrariVehicleAsset({ modelUrl, decoderPath }) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(decoderPath);
    dracoLoader.setDecoderConfig({ type: "wasm" });
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    try {
        const gltf = await loader.loadAsync(modelUrl);
        const model = gltf.scene.getObjectByName("RootNode");
        if (!model) throw new Error("Ferrari GLB is missing its RootNode.");
        for (const name of requiredMeshes) {
            if (!model.getObjectByName(name)?.isMesh) {
                throw new Error(`Ferrari GLB is missing required mesh "${name}".`);
            }
        }
        for (const name of requiredWheels) {
            if (!model.getObjectByName(name)?.isObject3D) {
                throw new Error(`Ferrari GLB is missing required wheel "${name}".`);
            }
        }
        return { model, scene: gltf.scene };
    } finally {
        dracoLoader.dispose();
    }
}
