import { VEHICLE_MATERIAL_PROFILES } from "../materials/vehicleMaterials.js";

const VALID_CATEGORIES = new Set(["compact", "sports", "rally", "classic"]);
const VALID_MODEL_TYPES = new Set(["procedural", "gltf", "hybrid", "obj"]);

export const VEHICLE_PHYSICS_PROFILES = deepFreeze({
    default: { mass: 1180, wheelBase: 2.7, drag: 0.0022, rolling: 0.018, brake: 38 },
    rally: { mass: 1320, wheelBase: 2.8, drag: 0.0028, rolling: 0.022, brake: 35 },
    classic: { mass: 1080, wheelBase: 2.5, drag: 0.0032, rolling: 0.026, brake: 32 },
});

const ferrariAttribution = {
    creator: "vicent091036",
    source: "https://sketchfab.com/3d-models/ferrari-458-italia-57bf6cc56931426e87494f554df1dab6",
    license: "CC BY 4.0",
};
const ferrariPerformance = { max: 76, acc: 31, grip: 1.0 };

// dimensions, wheelPositions, and modelConfig are optional until measured from
// the selected asset. GLB wheel pivots remain the runtime source of truth.
const definitions = [
    {
        id: "corolla",
        name: "Toyota Corolla Hatchback",
        category: "compact",
        description: "Configuración base Ferrari · perfil visual compacto.",
        color: 0x219780,
        modelType: "gltf",
        fallbackModelType: "procedural",
        modelPath: "models/ferrari.glb",
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
        attribution: ferrariAttribution,
    },
    {
        id: "gtr",
        name: "Nissan GT-R R35",
        category: "sports",
        description: "Configuración base Ferrari · perfil visual GT-R.",
        color: 0x637283,
        modelType: "gltf",
        fallbackModelType: "procedural",
        modelPath: "models/ferrari.glb",
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
        attribution: ferrariAttribution,
    },
    {
        id: "supra",
        name: "Toyota GR Supra A90",
        category: "sports",
        description: "Configuración base Ferrari · perfil visual Supra.",
        color: 0xca2025,
        modelType: "gltf",
        fallbackModelType: "procedural",
        modelPath: "models/ferrari.glb",
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
        attribution: ferrariAttribution,
    },
    {
        id: "sport",
        name: "Kukis GT",
        category: "sports",
        description: "Deportivo equilibrado · aceleración y velocidad punta.",
        color: 0x05a9e8,
        modelType: "gltf",
        fallbackModelType: "procedural",
        modelPath: null,
        modelConfig: {
            scale: 1,
            orientation: [0, 0, 0],
            visualDimensions: { length: 4.52, width: 1.93, height: 1.21 },
            wheelMounts: [
                [-1.17, 0.46, -1.46],
                [1.17, 0.46, -1.46],
                [-1.17, 0.46, 1.46],
                [1.17, 0.46, 1.46],
            ],
            materialRoles: {
                paint: ["body"],
                glass: ["glass"],
                details: ["trim"],
                tires: ["tire"],
                wheels: [/^rim_/],
                carbon: ["carbon_fibre_trim", "carbon fibre"],
                lights: ["lights_red"],
            },
            supportsCustomization: true,
            sharedResources: ["modelGeometry", "modelTextures"],
        },
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
        attribution: ferrariAttribution,
    },
    {
        id: "rally",
        name: "Rally X",
        category: "rally",
        description: "Configuración base Ferrari · perfil visual Rally X.",
        color: 0xff8b19,
        modelType: "gltf",
        fallbackModelType: "procedural",
        modelPath: "models/ferrari.glb",
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
        attribution: ferrariAttribution,
    },
    {
        id: "classic",
        name: "Retro 68",
        category: "classic",
        description: "Configuración base Ferrari · perfil visual Retro 68.",
        color: 0xd83c35,
        modelType: "gltf",
        fallbackModelType: "procedural",
        modelPath: "models/ferrari.glb",
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
        attribution: ferrariAttribution,
    },
    {
        id: "iso-grifo",
        name: "Iso Grifo",
        category: "classic",
        description: "GT clásico · modelo OBJ local.",
        color: 0x8795a1,
        modelType: "obj",
        modelPath: "models/CAR_iso_Grifo.obj",
        modelConfig: {
            scale: 0.005,
            orientation: [0, Math.PI, 0],
            position: [1.7866, 0.0944, -0.1583],
            hiddenObjects: ["background"],
            materialRoles: {
                paint: ["car car1"],
                wheels: [
                    "car wheel Null_2 wheel_4",
                    "car wheel Null_3 wheel_42",
                    "car wheel Null_1 wheel_44",
                    "car wheel Null wheel_46",
                ],
                tires: [
                    "car wheel Null_2 wheel_41",
                    "car wheel Null_3 wheel_43",
                    "car wheel Null_1 wheel_45",
                    "car wheel Null wheel_47",
                ],
            },
            supportsCustomization: true,
        },
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
    },
    {
        id: "low-poly",
        name: "Low Poly Car",
        category: "sports",
        description: "Deportivo ligero · modelo OBJ local.",
        color: 0x343a42,
        modelType: "obj",
        modelPath: "models/low_poly_car_obj/low poly car obj.obj",
        modelConfig: {
            scale: 0.52,
            orientation: [0, Math.PI, 0],
            position: [0, 0.4458, -1.0986],
            materialRoles: {
                paint: ["NEGRO_CUERPO"],
                glass: ["VIDRIO"],
                carbon: ["NEGRO_NEGRO"],
                tires: ["CAUCHO"],
                wheels: ["ring_metal"],
                details: ["GRIS_CLARO", "espejo"],
            },
            supportsCustomization: true,
        },
        materialProfile: "sport",
        physicsProfile: "default",
        performance: ferrariPerformance,
        customization: { supported: true, features: ["paint", "finish", "carbonFiber", "wheels", "vinyl"] },
    },
];

export const VEHICLE_DEFINITIONS = deepFreeze(definitions);
validateVehicleDefinitions(VEHICLE_DEFINITIONS);

const definitionsById = new Map(VEHICLE_DEFINITIONS.map((definition) => [definition.id, definition]));

export function validateVehicleDefinitions(items) {
    if (!Array.isArray(items)) throw new TypeError("Vehicle definitions must be an array.");
    const ids = new Set();
    for (const definition of items) {
        if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
            throw new TypeError("Each vehicle definition must be an object.");
        }
        for (const field of ["id", "name", "category", "description", "modelType", "performance"]) {
            if (definition[field] === undefined || definition[field] === null || definition[field] === "") {
                throw new TypeError(`Vehicle definition is missing required field "${field}".`);
            }
        }
        if (typeof definition.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(definition.id)) {
            throw new TypeError("Vehicle IDs must be lowercase alphanumeric identifiers.");
        }
        if (ids.has(definition.id)) throw new RangeError(`Duplicate vehicle ID "${definition.id}".`);
        ids.add(definition.id);
        if (typeof definition.name !== "string" || typeof definition.description !== "string") {
            throw new TypeError(`Vehicle "${definition.id}" name and description must be strings.`);
        }
        if (!VALID_CATEGORIES.has(definition.category)) {
            throw new RangeError(`Vehicle "${definition.id}" has an unsupported category.`);
        }
        if (!VALID_MODEL_TYPES.has(definition.modelType)) {
            throw new RangeError(`Vehicle "${definition.id}" has an unsupported model type.`);
        }
        if (definition.fallbackModelType !== undefined && !VALID_MODEL_TYPES.has(definition.fallbackModelType)) {
            throw new RangeError(`Vehicle "${definition.id}" has an unsupported fallback model type.`);
        }
        if (definition.modelPath !== undefined && definition.modelPath !== null) {
            if (typeof definition.modelPath !== "string"
                || !definition.modelPath
                || definition.modelPath.startsWith("/")
                || definition.modelPath.includes("\\")
                || definition.modelPath.split("/").includes("..")
                || /^[a-z][a-z\d+.-]*:/i.test(definition.modelPath)) {
                throw new TypeError(`Vehicle "${definition.id}" modelPath must be a safe relative asset path.`);
            }
        }
        if (["gltf", "hybrid"].includes(definition.modelType) && definition.modelPath === undefined) {
            throw new TypeError(`Vehicle "${definition.id}" requires modelPath for ${definition.modelType} models.`);
        }
        if (definition.modelType === "obj" && definition.modelPath === undefined) {
            throw new TypeError(`Vehicle "${definition.id}" requires modelPath for obj models.`);
        }
        if (["gltf", "hybrid"].includes(definition.modelType) && definition.modelPath
            && !/\.(?:glb|gltf)$/i.test(definition.modelPath)) {
            throw new TypeError(`Vehicle "${definition.id}" modelPath must reference a .glb or .gltf asset.`);
        }
        if (definition.modelType === "obj" && definition.modelPath && !/\.obj$/i.test(definition.modelPath)) {
            throw new TypeError(`Vehicle "${definition.id}" modelPath must reference a .obj asset.`);
        }
        if (definition.color !== undefined
            && (!Number.isInteger(definition.color) || definition.color < 0 || definition.color > 0xffffff)) {
            throw new TypeError(`Vehicle "${definition.id}" color must be a 24-bit integer.`);
        }
        for (const [key, value] of Object.entries(definition.performance)) {
            if (!["max", "acc", "grip"].includes(key) || !Number.isFinite(value) || value <= 0) {
                throw new TypeError(`Vehicle "${definition.id}" has invalid performance value "${key}".`);
            }
        }
        for (const field of ["max", "acc", "grip"]) {
            if (!Number.isFinite(definition.performance[field]) || definition.performance[field] <= 0) {
                throw new TypeError(`Vehicle "${definition.id}" performance.${field} must be positive and finite.`);
            }
        }
        if (definition.physicsProfile !== undefined && !VEHICLE_PHYSICS_PROFILES[definition.physicsProfile]) {
            throw new RangeError(`Vehicle "${definition.id}" has an unknown physics profile.`);
        }
        if (definition.materialProfile !== undefined
            && (typeof definition.materialProfile !== "string"
                || !Object.prototype.hasOwnProperty.call(VEHICLE_MATERIAL_PROFILES, definition.materialProfile))) {
            throw new RangeError(`Vehicle "${definition.id}" has an unknown material profile.`);
        }
        if (definition.dimensions !== undefined) validateDimensions(definition.dimensions, `Vehicle "${definition.id}" dimensions`);
        if (definition.wheelPositions !== undefined) validateWheelPositions(definition.wheelPositions, `Vehicle "${definition.id}" wheelPositions`);
        if (definition.modelConfig !== undefined) validateModelConfig(definition.modelConfig, definition.id);
        if (definition.customization !== undefined && typeof definition.customization.supported !== "boolean") {
            throw new TypeError(`Vehicle "${definition.id}" customization.supported must be a boolean.`);
        }
        if (definition.attribution !== undefined
            && (!definition.attribution || typeof definition.attribution !== "object" || Array.isArray(definition.attribution))) {
            throw new TypeError(`Vehicle "${definition.id}" attribution must be an object.`);
        }
    }
    return true;
}

export function getVehicleDefinition(id) {
    const definition = definitionsById.get(id);
    if (!definition) throw new RangeError(`Unknown vehicle ID "${id}".`);
    return definition;
}

export function getVehicleDefinitions() {
    return VEHICLE_DEFINITIONS;
}

export function getVehicleSpec(id) {
    const definition = getVehicleDefinition(id);
    return {
        name: definition.name,
        color: definition.color,
        max: definition.performance.max,
        acc: definition.performance.acc,
        grip: definition.performance.grip,
        desc: definition.description,
        physicsProfile: definition.physicsProfile || "default",
    };
}

export function getVehiclePhysicsProfile(id = "default") {
    const profile = VEHICLE_PHYSICS_PROFILES[id];
    if (!profile) throw new RangeError(`Unknown vehicle physics profile "${id}".`);
    return profile;
}

export function getNextVehicleId(currentId, direction = 1) {
    if (!Number.isInteger(direction) || direction === 0) throw new TypeError("Vehicle selection direction must be a non-zero integer.");
    const currentIndex = VEHICLE_DEFINITIONS.findIndex((definition) => definition.id === currentId);
    if (currentIndex < 0) throw new RangeError(`Unknown vehicle ID "${currentId}".`);
    const nextIndex = (currentIndex + direction % VEHICLE_DEFINITIONS.length + VEHICLE_DEFINITIONS.length)
        % VEHICLE_DEFINITIONS.length;
    return VEHICLE_DEFINITIONS[nextIndex].id;
}

export const CAR_SPECS = Object.fromEntries(VEHICLE_DEFINITIONS.map(({ id }) => [id, getVehicleSpec(id)]));

function validateDimensions(dimensions, label) {
    if (!dimensions || typeof dimensions !== "object" || Array.isArray(dimensions)) {
        throw new TypeError(`${label} must be an object.`);
    }
    for (const field of ["length", "width", "height"]) {
        if (!Number.isFinite(dimensions[field]) || dimensions[field] <= 0) {
            throw new TypeError(`${label}.${field} must be positive and finite.`);
        }
    }
}

function validateWheelPositions(positions, label) {
    if (!Array.isArray(positions) || positions.length !== 4) {
        throw new TypeError(`${label} must contain exactly four wheel positions.`);
    }
    const unique = new Set();
    for (const position of positions) {
        if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) {
            throw new TypeError(`${label} entries must be finite [x, y, z] coordinates.`);
        }
        unique.add(position.join(","));
    }
    if (unique.size !== 4
        || new Set(positions.map(([x]) => Math.sign(x))).size !== 2
        || new Set(positions.map(([, , z]) => Math.sign(z))).size !== 2) {
        throw new RangeError(`${label} must define four distinct wheels on both sides and axles.`);
    }
}

function validateModelConfig(config, vehicleId) {
    if (!config || typeof config !== "object" || Array.isArray(config)) {
        throw new TypeError(`Vehicle "${vehicleId}" modelConfig must be an object.`);
    }
    if (config.orientation !== undefined
        && (!Array.isArray(config.orientation) || config.orientation.length !== 3 || !config.orientation.every(Number.isFinite))) {
        throw new TypeError(`Vehicle "${vehicleId}" model orientation must be three finite angles.`);
    }
    if (config.position !== undefined
        && (!Array.isArray(config.position) || config.position.length !== 3 || !config.position.every(Number.isFinite))) {
        throw new TypeError(`Vehicle "${vehicleId}" model position must be three finite coordinates.`);
    }
    if (config.scale !== undefined) {
        const scale = typeof config.scale === "number" ? [config.scale] : config.scale;
        if (!Array.isArray(scale) || ![1, 3].includes(scale.length)
            || !scale.every((value) => Number.isFinite(value) && value > 0)) {
            throw new TypeError(`Vehicle "${vehicleId}" model scale must be a positive number or vector.`);
        }
    }
    if (config.visualDimensions !== undefined) validateDimensions(config.visualDimensions, `Vehicle "${vehicleId}" visualDimensions`);
    if (config.wheelMounts !== undefined) validateWheelPositions(config.wheelMounts, `Vehicle "${vehicleId}" wheelMounts`);
    if (config.materialRoles !== undefined
        && (!config.materialRoles || typeof config.materialRoles !== "object" || Array.isArray(config.materialRoles)
            || Object.entries(config.materialRoles).some(([role, patterns]) => {
                const values = Array.isArray(patterns) ? patterns : [patterns];
                return !role || values.length === 0
                    || values.some((pattern) => typeof pattern !== "string" && !(pattern instanceof RegExp));
            }))) {
        throw new TypeError(`Vehicle "${vehicleId}" materialRoles must map role names to material patterns.`);
    }
    if (config.supportsCustomization !== undefined && typeof config.supportsCustomization !== "boolean") {
        throw new TypeError(`Vehicle "${vehicleId}" supportsCustomization must be a boolean.`);
    }
    if (config.hiddenObjects !== undefined
        && (!Array.isArray(config.hiddenObjects) || config.hiddenObjects.some((name) => typeof name !== "string" || !name))) {
        throw new TypeError(`Vehicle "${vehicleId}" hiddenObjects must be an array of names.`);
    }
    if (config.sharedResources !== undefined
        && (!Array.isArray(config.sharedResources) || config.sharedResources.some((resource) => typeof resource !== "string" || !resource))) {
        throw new TypeError(`Vehicle "${vehicleId}" sharedResources must be an array of names.`);
    }
}

function deepFreeze(value) {
    if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
    for (const nested of Object.values(value)) deepFreeze(nested);
    return Object.freeze(value);
}
