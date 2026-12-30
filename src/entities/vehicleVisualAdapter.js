const DEFAULT_MATERIAL_ROLES = {
    paint: ["body"],
    glass: ["glass"],
    details: ["trim"],
    tires: ["tire"],
    wheels: [/^rim_/],
    carbon: ["carbon_fibre_trim", "carbon fibre"],
    lights: ["lights_red"],
};

function normalizePatterns(value) {
    if (value === undefined) return [];
    return (Array.isArray(value) ? value : [value]).filter((pattern) => (
        typeof pattern === "string" || pattern instanceof RegExp
    ));
}

function matches(object, patterns) {
    return patterns.some((pattern) => pattern instanceof RegExp
        ? pattern.test(object.name)
        : object.name === pattern);
}

function resolveRole(object, roles) {
    for (const [role, patterns] of Object.entries(roles)) {
        if (matches(object, normalizePatterns(patterns))) return role;
    }
    return null;
}

function resolveWheels(model, config) {
    const configuredNames = normalizePatterns(config?.wheelNames);
    const wheels = configuredNames
        .map((name) => typeof name === "string" ? model.getObjectByName(name) : null)
        .filter(Boolean);
    if (wheels.length === 4) return wheels;

    const defaults = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]
        .map((name) => model.getObjectByName(name))
        .filter(Boolean);
    return defaults;
}

export function adaptVehicleVisual({
    THREE,
    template,
    materials,
    quality,
    brakeLights,
    modelConfig,
}) {
    const model = template.clone(true);
    const roles = {
        ...DEFAULT_MATERIAL_ROLES,
        ...(modelConfig?.materialRoles || {}),
    };
    const brakeLight = new THREE.MeshStandardMaterial({
        color: 0x8f1618,
        emissive: 0x560808,
        emissiveIntensity: 0.5,
        roughness: 0.32,
    });
    const glass = new THREE.MeshPhysicalMaterial({
        color: 0xb5d1dc,
        metalness: 0.08,
        roughness: quality === "low" ? 0.2 : 0.08,
        clearcoat: quality === "low" ? 0.45 : 1,
        clearcoatRoughness: 0.04,
        transmission: quality === "low" ? 0 : 0.68,
        thickness: 0.2,
        ior: 1.45,
    });

    let body = null;
    const hiddenObjects = new Set(modelConfig?.hiddenObjects || []);
    const replacements = {
        paint: materials.paint,
        glass,
        details: materials.details,
        tires: materials.rubber,
        wheels: materials.alloy,
        carbon: materials.carbon,
        lights: brakeLight,
    };
    model.traverse((object) => {
        if (hiddenObjects.has(object.name)) {
            object.visible = false;
            return;
        }
        if (!object.isMesh) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const objectRole = resolveRole(object, roles);
        const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
        const mappedMaterials = sourceMaterials.map((sourceMaterial) => {
            const role = objectRole || resolveRole({ name: sourceMaterial?.name || "" }, roles);
            const replacement = replacements[role];
            if (role === "paint" && replacement) body = body || object;
            return replacement || sourceMaterial;
        });
        if (mappedMaterials.some((material, index) => material !== sourceMaterials[index])) {
            object.material = Array.isArray(object.material) ? mappedMaterials : mappedMaterials[0];
        }
    });

    const scale = modelConfig?.scale;
    if (scale !== undefined) {
        const values = typeof scale === "number" ? [scale, scale, scale] : scale;
        model.scale.set(...values);
    }
    const orientation = modelConfig?.orientation;
    if (orientation) model.rotation.set(...orientation);
    const position = modelConfig?.position;
    if (position) model.position.set(...position);
    const wheelMounts = modelConfig?.wheelMounts;
    const wheels = resolveWheels(model, modelConfig);
    if (wheelMounts) {
        wheels.forEach((wheel, index) => {
            if (wheelMounts[index]) wheel.position.set(...wheelMounts[index]);
        });
    }

    brakeLights.push(brakeLight);
    return { model, body, wheels, frontWheels: wheels.slice(0, 2), glass };
}
