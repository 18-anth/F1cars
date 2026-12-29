import { VEHICLE_TEXTURE_SIZES } from "./vehicleTextureLibrary.js";
import { ResourceScope } from "../core/resourceScope.js";

const finishes = new Set(["metallic", "pearl", "matte"]);
const patterns = new Set(["stripes", "checkerboard", "speed"]);
const customizationFields = new Set([
    "primaryColor", "secondaryColor", "finish", "carbonFiber", "carbonColor", "wheelColor", "vinyl",
]);
const vinylFields = new Set([
    "number", "logo", "pattern", "stripes", "primaryColor", "secondaryColor",
]);

function assertColor(value, name) {
    const validNumber = Number.isInteger(value) && value >= 0 && value <= 0xffffff;
    const validString = typeof value === "string" && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value);
    if (!validNumber && !validString) throw new TypeError(`${name} must be a #RGB/#RRGGBB string or 24-bit integer.`);
    return value;
}

function normalizeVinyl(vinyl, previous = null) {
    if (vinyl === null) return null;
    if (!vinyl || typeof vinyl !== "object" || Array.isArray(vinyl)) {
        throw new TypeError("vinyl must be an object or null.");
    }
    for (const key of Object.keys(vinyl)) {
        if (!vinylFields.has(key)) throw new RangeError(`Unknown vinyl option: ${key}.`);
    }
    const design = { ...(previous || {}), ...vinyl };
    if (design.number !== undefined && !/^[\w-]{1,4}$/.test(String(design.number))) {
        throw new TypeError("vinyl.number must contain one to four letters, digits, or hyphens.");
    }
    if (design.logo !== undefined && (typeof design.logo !== "string" || design.logo.length > 24)) {
        throw new TypeError("vinyl.logo must be a string of at most 24 characters.");
    }
    if (design.pattern !== undefined && design.pattern !== "none" && !patterns.has(design.pattern)) {
        throw new RangeError("vinyl.pattern must be stripes, checkerboard, speed, or none.");
    }
    if (design.stripes !== undefined && typeof design.stripes !== "boolean") {
        throw new TypeError("vinyl.stripes must be a boolean.");
    }
    if (design.primaryColor !== undefined) assertColor(design.primaryColor, "vinyl.primaryColor");
    if (design.secondaryColor !== undefined) assertColor(design.secondaryColor, "vinyl.secondaryColor");
    return design;
}

export function createDefaultVehicleCustomization(primaryColor) {
    return {
        primaryColor,
        secondaryColor: 0xffffff,
        finish: "metallic",
        carbonFiber: true,
        carbonColor: 0xffffff,
        wheelColor: 0xb9c6ca,
        vinyl: null,
    };
}

export function mergeVehicleCustomization(current, patch) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
        throw new TypeError("Vehicle customization must be an object.");
    }
    for (const key of Object.keys(patch)) {
        if (!customizationFields.has(key)) throw new RangeError(`Unknown vehicle customization: ${key}.`);
    }
    const next = { ...current, ...patch };
    if (patch.primaryColor !== undefined) assertColor(patch.primaryColor, "primaryColor");
    if (patch.secondaryColor !== undefined) assertColor(patch.secondaryColor, "secondaryColor");
    if (patch.carbonColor !== undefined) assertColor(patch.carbonColor, "carbonColor");
    if (patch.wheelColor !== undefined) assertColor(patch.wheelColor, "wheelColor");
    if (patch.finish !== undefined && !finishes.has(patch.finish)) {
        throw new RangeError("finish must be metallic, pearl, or matte.");
    }
    if (patch.carbonFiber !== undefined && typeof patch.carbonFiber !== "boolean") {
        throw new TypeError("carbonFiber must be a boolean.");
    }
    if (Object.prototype.hasOwnProperty.call(patch, "vinyl")) {
        next.vinyl = normalizeVinyl(patch.vinyl, current.vinyl);
    }
    return next;
}

function drawStripes(context, size, color, secondaryColor) {
    context.fillStyle = color;
    context.fillRect(0, size * 0.42, size, size * 0.035);
    context.fillStyle = secondaryColor;
    context.fillRect(0, size * 0.465, size, size * 0.018);
    context.fillRect(0, size * 0.515, size, size * 0.018);
    context.fillStyle = color;
    context.fillRect(0, size * 0.55, size, size * 0.035);
}

function drawPattern(context, size, pattern, color, secondaryColor, layout) {
    const bands = layout === "shell" ? [size * 0.009, size * 0.524] : [size * 0.105, size * 0.87];
    if (pattern === "stripes") {
        drawStripes(context, size, color, secondaryColor);
    } else if (pattern === "checkerboard") {
        const columns = 32;
        const cellWidth = size / columns;
        const bandHeight = size * 0.018;
        for (const bandY of bands) {
            for (let x = 0; x < columns; x++) {
                if (x % 2 === 0) {
                    context.fillStyle = color;
                    context.fillRect(x * cellWidth, bandY, cellWidth, bandHeight);
                } else {
                    context.fillStyle = secondaryColor;
                    context.fillRect(x * cellWidth, bandY, cellWidth, bandHeight);
                }
            }
        }
    } else if (pattern === "speed") {
        for (const [index, bandY] of bands.entries()) {
            const direction = index === 0 ? 1 : -1;
            context.fillStyle = color;
            const span = size * (layout === "shell" ? 0.006 : 0.035);
            for (const x of [size * 0.12, size * 0.58]) {
                context.beginPath();
                context.moveTo(x, bandY);
                context.lineTo(x + size * 0.2, bandY - direction * span);
                context.lineTo(x + size * 0.18, bandY + direction * span * 0.35);
                context.lineTo(x - size * 0.02, bandY + direction * span * 1.5);
                context.closePath();
                context.fill();
            }
        }
        context.fillStyle = secondaryColor;
        for (const bandY of bands) context.fillRect(size * 0.12, bandY, size * 0.76, size * 0.006);
    }
}

export function createVinylTexture(THREE, design, quality, { createCanvas = (size) => {
    if (!globalThis.document?.createElement) throw new Error("Vinyl designs require a browser canvas.");
    const canvas = globalThis.document.createElement("canvas");
    canvas.width = canvas.height = size;
    return canvas;
}, layout = "shell" } = {}) {
    const level = VEHICLE_TEXTURE_SIZES[quality] ? quality : "medium";
    const size = level === "low" ? 256 : level === "medium" ? 512 : 1024;
    const canvas = createCanvas(size);
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to create the vehicle vinyl canvas context.");
    context.clearRect(0, 0, size, size);

    const primary = design.primaryColor || "#f4f6f8";
    const secondary = design.secondaryColor || "#e63935";
    if (design.pattern && design.pattern !== "none") {
        drawPattern(context, size, design.pattern, primary, secondary, layout);
    }
    if (design.stripes) drawStripes(context, size, primary, secondary);

    if (design.number) {
        const fontScale = layout === "shell" ? 0.045 : 0.1;
        context.font = `900 ${Math.round(size * fontScale)}px Arial, sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineWidth = Math.max(1, size * (layout === "shell" ? 0.002 : 0.006));
        context.strokeStyle = secondary;
        context.fillStyle = primary;
        const numberRows = layout === "shell" ? [size * 0.009, size * 0.49] : [size * 0.2, size * 0.8];
        for (const y of numberRows) {
            if (layout === "shell") {
                context.save();
                context.translate(size * 0.5, y);
                context.scale(2.5, 1);
                context.strokeText(String(design.number), 0, 0);
                context.fillText(String(design.number), 0, 0);
                context.restore();
            } else {
                context.strokeText(String(design.number), size * 0.5, y, size * 0.4);
                context.fillText(String(design.number), size * 0.5, y, size * 0.4);
            }
        }
        if (layout === "shell") {
            context.font = `900 ${Math.round(size * 0.12)}px Arial, sans-serif`;
            context.lineWidth = Math.max(2, size * 0.006);
            context.strokeText(String(design.number), size * 0.27, size * 0.26, size * 0.3);
            context.fillText(String(design.number), size * 0.27, size * 0.26, size * 0.3);
        }
    }
    if (design.logo) {
        context.font = `700 ${Math.round(size * (layout === "shell" ? 0.02 : 0.035))}px Arial, sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = secondary;
        const logoRows = layout === "shell" ? [size * 0.009, size * 0.49] : [size * 0.2, size * 0.58];
        for (const y of logoRows) context.fillText(design.logo, size * (layout === "shell" ? 0.82 : 0.5), y);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = quality === "high" ? 8 : quality === "medium" ? 4 : 2;
    texture.needsUpdate = true;
    return texture;
}

function createClearVinylTexture(THREE) {
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

export function setPaintVinylOverlay(THREE, material, texture, uvScale = [0.25, 0.25]) {
    const installing = !material.userData.vehicleVinylOverlay;
    if (installing) {
        const originalCompile = material.onBeforeCompile;
        const originalCacheKey = material.customProgramCacheKey;
        material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
            originalCompile.call(this, shader, renderer);
            const vertexPars = "#include <uv_pars_vertex>";
            const vertexUv = "#include <uv_vertex>";
            const fragmentPars = "#include <common>";
            const fragmentMap = "#include <map_fragment>";
            if (!shader.vertexShader.includes(vertexPars) || !shader.vertexShader.includes(vertexUv)
                || !shader.fragmentShader.includes(fragmentPars) || !shader.fragmentShader.includes(fragmentMap)) {
                throw new Error("Three.js shader chunks required for vehicle vinyl overlays were not found.");
            }
            shader.vertexShader = shader.vertexShader
                .replace(vertexPars, `${vertexPars}\nvarying vec2 vVehicleVinylUv;`)
                .replace(vertexUv, `${vertexUv}\nvVehicleVinylUv = uv;`);
            shader.fragmentShader = shader.fragmentShader
                .replace(fragmentPars, `${fragmentPars}\nuniform sampler2D vehicleVinylMap;\nuniform vec2 vehicleVinylUvScale;\nvarying vec2 vVehicleVinylUv;`)
                .replace(fragmentMap, `${fragmentMap}
                vec4 vehicleVinyl = texture2D(vehicleVinylMap, vVehicleVinylUv * vehicleVinylUvScale);
                vec3 vehicleVinylSrgb = vehicleVinyl.rgb;
                vehicleVinyl.rgb = mix(
                    vehicleVinylSrgb / 12.92,
                    pow((vehicleVinylSrgb + 0.055) / 1.055, vec3(2.4)),
                    step(vec3(0.04045), vehicleVinylSrgb)
                );
                diffuseColor.rgb = mix(diffuseColor.rgb, vehicleVinyl.rgb, vehicleVinyl.a);`);
            shader.uniforms.vehicleVinylMap = { value: material.userData.vehicleVinylTexture };
            shader.uniforms.vehicleVinylUvScale = { value: material.userData.vehicleVinylUvScale };
            material.userData.vehicleVinylShader = shader;
        };
        material.customProgramCacheKey = function customProgramCacheKey() {
            return `${originalCacheKey.call(this)}:vehicle-vinyl-v1`;
        };
        material.userData.vehicleVinylOverlay = true;
    }
    material.userData.vehicleVinylTexture = texture;
    material.userData.vehicleVinylUvScale = new THREE.Vector2(...uvScale);
    if (material.userData.vehicleVinylShader) {
        material.userData.vehicleVinylShader.uniforms.vehicleVinylMap.value = texture;
        material.userData.vehicleVinylShader.uniforms.vehicleVinylUvScale.value.copy(material.userData.vehicleVinylUvScale);
    }
    if (installing) material.needsUpdate = true;
}

function replaceMaterial(root, previous, next) {
    root.traverse((object) => {
        if (!object.material) return;
        if (Array.isArray(object.material)) {
            object.material = object.material.map((material) => material === previous ? next : material);
        } else if (object.material === previous) {
            object.material = next;
        }
    });
}

function uniqueVariant(root, source, variants, scope) {
    let variant = variants.get(source);
    if (!variant) {
        variant = source.clone();
        scope.trackMaterial(variant);
        replaceMaterial(root, source, variant);
        variants.set(source, variant);
    }
    return variant;
}

function setFinish(material, finish) {
    const base = material.userData.finishDefaults;
    const previousIridescence = material.iridescence || 0;
    const previousClearcoatEnabled = (material.clearcoat || 0) > 0;
    if (finish === "matte") {
        material.metalness = base.metalness * 0.12;
        material.roughness = 0.76;
        if ("clearcoat" in material) {
            material.clearcoat = 0;
            material.clearcoatRoughness = 1;
            material.iridescence = 0;
        }
    } else {
        material.metalness = base.metalness;
        material.roughness = finish === "pearl" ? base.roughness * 0.92 : base.roughness;
        if ("clearcoat" in material) {
            material.clearcoat = base.clearcoat;
            material.clearcoatRoughness = finish === "pearl" ? Math.min(base.clearcoatRoughness, 0.12) : base.clearcoatRoughness;
            material.iridescence = finish === "pearl" ? 0.38 : 0;
            material.iridescenceIOR = 1.3;
            material.iridescenceThicknessRange = [100, 380];
        }
    }
    if ((material.iridescence || 0) !== previousIridescence
        || ((material.clearcoat || 0) > 0) !== previousClearcoatEnabled) material.needsUpdate = true;
}

export function applyVehicleCustomization({
    THREE,
    root,
    materials,
    customization,
    quality,
    resourceScope,
    variants,
    vinylScope,
    uvScale,
}) {
    const { paint, carbon, alloy } = materials;
    paint.color.set(customization.primaryColor);
    materials.details.color.set(customization.secondaryColor);
    setFinish(paint, customization.finish);

    if (!customization.carbonFiber || customization.carbonColor !== 0xffffff || variants.has(carbon)) {
        const carbonVariant = uniqueVariant(root, carbon, variants, resourceScope);
        const carbonMap = customization.carbonFiber ? carbon.map : null;
        const carbonNormalMap = customization.carbonFiber ? carbon.normalMap : null;
        const carbonRoughnessMap = customization.carbonFiber ? carbon.roughnessMap : null;
        const carbonMetalnessMap = customization.carbonFiber ? carbon.metalnessMap : null;
        const mapsChanged = carbonVariant.map !== carbonMap
            || carbonVariant.normalMap !== carbonNormalMap
            || carbonVariant.roughnessMap !== carbonRoughnessMap
            || carbonVariant.metalnessMap !== carbonMetalnessMap;
        carbonVariant.color.set(customization.carbonFiber ? customization.carbonColor : 0x181b1e);
        carbonVariant.map = carbonMap;
        carbonVariant.normalMap = carbonNormalMap;
        carbonVariant.roughnessMap = carbonRoughnessMap;
        carbonVariant.metalnessMap = carbonMetalnessMap;
        carbonVariant.roughness = customization.carbonFiber ? carbon.roughness : 0.58;
        carbonVariant.metalness = customization.carbonFiber ? carbon.metalness : 0.12;
        if (mapsChanged) carbonVariant.needsUpdate = true;
    }
    if (customization.wheelColor !== 0xb9c6ca || variants.has(alloy)) {
        const alloyVariant = uniqueVariant(root, alloy, variants, resourceScope);
        alloyVariant.color.set(customization.wheelColor);
    }

    const design = customization.vinyl ? {
        ...customization.vinyl,
        primaryColor: customization.vinyl.primaryColor ?? customization.secondaryColor,
        secondaryColor: customization.vinyl.secondaryColor ?? customization.primaryColor,
    } : null;
    const designKey = design ? JSON.stringify(Object.keys(design).sort().map((key) => [key, design[key]])) : null;
    if (designKey === (paint.userData.vehicleVinylDesignKey ?? null)) return vinylScope;

    const previousVinylScope = vinylScope;
    const nextVinylScope = new ResourceScope();
    if (design) {
        const vinylTexture = createVinylTexture(THREE, {
            ...design,
        }, quality, { layout: uvScale[0] === 0.25 ? "shell" : "flat" });
        nextVinylScope.trackTexture(vinylTexture);
        setPaintVinylOverlay(THREE, paint, vinylTexture, uvScale);
    } else if (paint.userData.vehicleVinylOverlay) {
        const clearTexture = createClearVinylTexture(THREE);
        nextVinylScope.trackTexture(clearTexture);
        setPaintVinylOverlay(THREE, paint, clearTexture, uvScale);
    }
    paint.userData.vehicleVinylDesignKey = designKey;
    previousVinylScope.dispose();
    return nextVinylScope;
}
