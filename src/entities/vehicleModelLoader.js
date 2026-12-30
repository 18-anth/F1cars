import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";

export async function loadVehicleModel({ modelUrl, decoderPath }) {
    if (/\.obj(?:[?#]|$)/i.test(modelUrl)) return loadObjVehicleModel(modelUrl);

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

async function loadObjVehicleModel(modelUrl) {
    const response = await fetch(modelUrl);
    if (!response.ok) throw new Error(`Failed to load vehicle OBJ (${response.status}): ${modelUrl}`);
    const source = await response.text();
    const materialLibrary = source.match(/^\s*mtllib\s+(.+?)\s*$/m)?.[1];
    const loader = new OBJLoader();

    if (materialLibrary) {
        const materialUrl = new URL(materialLibrary, modelUrl);
        const materialResponse = await fetch(materialUrl);
        if (!materialResponse.ok) {
            throw new Error(`Failed to load vehicle MTL (${materialResponse.status}): ${materialUrl.href}`);
        }
        const materialDirectory = new URL(".", materialUrl).href;
        const materials = new MTLLoader().parse(await materialResponse.text(), materialDirectory);
        materials.preload();
        loader.setMaterials(materials);
    }

    const scene = loader.parse(source);
    if (!scene?.isObject3D) throw new Error("The vehicle OBJ does not contain a valid scene.");
    return { model: scene, scene, animations: [] };
}
