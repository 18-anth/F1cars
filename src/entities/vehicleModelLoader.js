import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function loadVehicleModel({ modelUrl, decoderPath }) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(decoderPath);
    dracoLoader.setDecoderConfig({ type: "wasm" });
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    try {
        const gltf = await loader.loadAsync(modelUrl);
        if (!gltf?.scene?.isObject3D) throw new Error("The vehicle asset does not contain a valid scene.");
        const model = gltf.scene.getObjectByName("RootNode") || gltf.scene;
        return { model, scene: gltf.scene, animations: gltf.animations || [] };
    } finally {
        dracoLoader.dispose();
    }
}
