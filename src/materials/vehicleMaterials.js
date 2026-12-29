import { getVehicleTexture } from "./vehicleTextureLibrary.js";

const sharedMaterials = new Map();

export const VEHICLE_MATERIAL_PROFILES = {
    corolla: { textures: { paint: "paint", carbon: "carbon", rubber: "rubber", alloy: "alloy" }, paint: { metalness: 0.58, roughness: 0.29, clearcoat: 0.85, clearcoatRoughness: 0.14 } },
    gtr: { textures: { paint: "paint", carbon: "carbon", rubber: "rubber", alloy: "alloy" }, paint: { metalness: 0.78, roughness: 0.23, clearcoat: 1, clearcoatRoughness: 0.09 } },
    supra: { textures: { paint: "paint", carbon: "carbon", rubber: "rubber", alloy: "alloy" }, paint: { metalness: 0.72, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.1 } },
    sport: { textures: { paint: "paint", carbon: "carbon", rubber: "rubber", alloy: "alloy" }, paint: { metalness: 0.65, roughness: 0.28, clearcoat: 0.85, clearcoatRoughness: 0.15 } },
    rally: { textures: { paint: "paint", carbon: "carbon", rubber: "rubber", alloy: "alloy" }, paint: { metalness: 0.24, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.28 } },
    classic: { textures: { paint: "paint", carbon: "carbon", rubber: "rubber", alloy: "alloy" }, paint: { metalness: 0.35, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18 } },
};

function mapsFor(THREE, kind, quality, names, trackTexture) {
    return Object.fromEntries(names.map((name) => [
        name === "albedo" ? "map" : `${name}Map`,
        getVehicleTexture(THREE, kind, name, quality, trackTexture),
    ]));
}

function getSharedMaterial(key, createMaterial, trackMaterial) {
    let material = sharedMaterials.get(key);
    if (!material) {
        material = createMaterial();
        sharedMaterials.set(key, material);
        trackMaterial(material);
    }
    return material;
}

export function createVehicleMaterials(THREE, { type, color, quality, trackTexture, trackMaterial }) {
    const high = quality === "high";
    const detailed = quality !== "low";
    const profile = VEHICLE_MATERIAL_PROFILES[type] || VEHICLE_MATERIAL_PROFILES.sport;
    const paintMaps = mapsFor(
        THREE,
        profile.textures.paint,
        quality,
        ["albedo", "roughness", ...(detailed ? ["normal"] : []), ...(high ? ["metalness"] : [])],
        trackTexture,
    );
    const carbonMaps = mapsFor(
        THREE,
        profile.textures.carbon,
        quality,
        ["albedo", "roughness", ...(detailed ? ["normal"] : []), ...(high ? ["metalness"] : [])],
        trackTexture,
    );
    const rubberMaps = mapsFor(
        THREE,
        profile.textures.rubber,
        quality,
        ["albedo", "roughness", ...(detailed ? ["normal"] : [])],
        trackTexture,
    );
    const alloyMaps = mapsFor(
        THREE,
        profile.textures.alloy,
        quality,
        ["roughness", ...(detailed ? ["normal"] : []), ...(high ? ["metalness"] : [])],
        trackTexture,
    );

    const finishDefaults = quality === "low"
        ? { metalness: 0.35, roughness: 0.4, clearcoat: 0, clearcoatRoughness: 0.3 }
        : {
            metalness: profile.paint.metalness,
            roughness: profile.paint.roughness,
            clearcoat: profile.paint.clearcoat,
            clearcoatRoughness: profile.paint.clearcoatRoughness,
        };
    const paint = high
        ? new THREE.MeshPhysicalMaterial({
            color,
            ...finishDefaults,
            envMapIntensity: 1,
            normalScale: new THREE.Vector2(0.075, 0.075),
            ...paintMaps,
        })
        : quality === "low"
            ? new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.4, ...paintMaps })
            : new THREE.MeshPhysicalMaterial({
                color,
                ...finishDefaults,
                envMapIntensity: 0.8,
                normalScale: new THREE.Vector2(0.075, 0.075),
                ...paintMaps,
            });
    paint.userData.finishDefaults = finishDefaults;
    paint.userData.quality = quality;
    const carbon = getSharedMaterial(
        `${quality}:${profile.textures.carbon}`,
        () => new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: 0.28,
            roughness: 0.38,
            normalScale: new THREE.Vector2(0.22, 0.22),
            ...carbonMaps,
        }),
        trackMaterial,
    );
    const rubber = getSharedMaterial(
        `${quality}:${profile.textures.rubber}`,
        () => new THREE.MeshStandardMaterial({
            color: 0x17191b,
            roughness: 0.9,
            normalScale: new THREE.Vector2(0.24, 0.24),
            ...rubberMaps,
        }),
        trackMaterial,
    );
    const alloy = getSharedMaterial(
        `${quality}:${profile.textures.alloy}`,
        () => new THREE.MeshStandardMaterial({
            color: 0xb9c6ca,
            metalness: 0.86,
            roughness: 0.25,
            normalScale: new THREE.Vector2(0.12, 0.12),
            ...alloyMaps,
        }),
        trackMaterial,
    );
    const details = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.68,
        roughness: 0.28,
    });
    return { paint, carbon, rubber, alloy, details };
}

export function clearVehicleMaterialCache() {
    sharedMaterials.clear();
}
