import { buildRoadCar } from "./roadCars.js";
import { ResourceScope } from "../core/resourceScope.js";
import { CAR_SPECS, getVehicleDefinition, getVehicleSpec } from "../data/vehicleCatalog.js";
import { clearVehicleMaterialCache, createVehicleMaterials } from "../materials/vehicleMaterials.js";
import { clearVehicleTextureCache } from "../materials/vehicleTextureLibrary.js";
import {
    applyVehicleCustomization,
    createDefaultVehicleCustomization,
    mergeVehicleCustomization,
} from "../materials/vehicleCustomization.js";
import { adaptVehicleVisual } from "./vehicleVisualAdapter.js";

export { CAR_SPECS };

function alloyWheel(THREE, parent, side, radius, depth, metal) {
    const face = new THREE.Group();
    face.position.x = side * depth;
    face.rotation.y = Math.PI / 2;
    parent.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.025, 6, 24), metal);
    face.add(ring);
    for (let i = 0; i < 3; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.95, 0.038, 0.035), metal);
        spoke.rotation.z = i * Math.PI / 3;
        face.add(spoke);
    }
}

function addVehicleModel(THREE, template, visual, materials, quality, brakeLights, isolateDamageMesh, modelConfig) {
    const adapted = adaptVehicleVisual({
        THREE, template, materials, quality, brakeLights, modelConfig,
    });
    if (isolateDamageMesh && adapted.body?.geometry) adapted.body.geometry = adapted.body.geometry.clone();
    visual.add(adapted.model);
    return adapted;
}

let shadowTexture;
let brakeHalo;
let sharedResources = new ResourceScope();

function trackSharedResource(resource) {
    if (sharedResources.disposed) sharedResources = new ResourceScope();
    sharedResources.track(resource);
}

const trackSharedTexture = trackSharedResource;

export function disposeSharedCarResources() {
    sharedResources.dispose();
    sharedResources = new ResourceScope();
    clearVehicleTextureCache();
    clearVehicleMaterialCache();
    shadowTexture = undefined;
    brakeHalo = undefined;
}

function trackVehicleResource(parent, resource) {
    const scope = parent.userData.resourceScope;
    if (!scope) throw new Error("Vehicle resources must be tracked by their owning ResourceScope.");
    scope.track(resource);
}

export function brakeGlow(T, parent, forwardSign, strength) {
    if (!parent.userData.stopGlows) {
        if (!brakeHalo) {
            const c = document.createElement("canvas"); c.width = c.height = 32;
            const ctx = c.getContext("2d"), g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
            g.addColorStop(0, "#ffb58e"); g.addColorStop(.22, "rgba(255,44,20,.55)"); g.addColorStop(1, "rgba(255,12,0,0)");
            ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32); brakeHalo = new T.CanvasTexture(c);
            trackSharedTexture(brakeHalo);
        }
        const material = new T.SpriteMaterial({ map: brakeHalo, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
        parent.userData.stopGlows = [-1, 1].map(side => {
            const glow = new T.Sprite(material);
            glow.position.set(side * .72, .78, -forwardSign * 2.26);
            glow.scale.set(.62, .31, 1); parent.add(glow); return glow;
        });
        trackVehicleResource(parent, material);
    }
    for (const glow of parent.userData.stopGlows) glow.visible = strength;
}
export function installRoadLighting(T, root, forwardSign) {
    const beams = new T.Group();
    for (const side of [-1, 1]) {
        const lamp = new T.SpotLight(0xfff2d5, 135, 68, 0.29, 0.62, 1.25);
        lamp.position.set(side * .71, .76, forwardSign * 1.99);
        lamp.target.position.set(side * 2, .04, forwardSign * 17);
        beams.add(lamp, lamp.target);
    }
    root.add(beams); beams.visible = false;
    root.userData.roadBeams = beams;
    if (!shadowTexture) {
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
        const ctx = canvas.getContext("2d"), shade = ctx.createRadialGradient(32, 32, 8, 32, 32, 32);
        shade.addColorStop(0, "rgba(0,0,0,.85)"); shade.addColorStop(.7, "rgba(0,0,0,.47)"); shade.addColorStop(1, "transparent");
        ctx.fillStyle = shade; ctx.fillRect(0, 0, 64, 64); shadowTexture = new T.CanvasTexture(canvas);
        trackSharedTexture(shadowTexture);
    }
    const shadow = new T.Mesh(new T.PlaneGeometry(3.3, 5.8), new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .032; root.add(shadow);
    trackVehicleResource(root, beams);
    trackVehicleResource(root, shadow);
    return beams;
}
export function createPlayerCar({
    THREE, world, type = "sport", quality = "high", customization: initialCustomization = {}, vehicleModel,
}) {
    getVehicleDefinition(type);
    const root = new THREE.Group(); world.add(root);
    const visual = new THREE.Group(); root.add(visual);
    const cockpit = new THREE.Group(); root.add(cockpit);
    const lifetimeResources = new ResourceScope();
    root.userData.resourceScope = lifetimeResources;
    let visualResources = new ResourceScope();
    let vinylResources = new ResourceScope();
    let destroyed = false;
    let bodyMaterial;
    let bodyMesh;
    let materials;
    let materialVariants = new Map();
    let vinylUvScale = [1, 1];
    let vehicleModelConfig = null;
    let customization = mergeVehicleCustomization(createDefaultVehicleCustomization(getVehicleSpec(type).color), initialCustomization);
    let hasCustomPrimaryColor = initialCustomization.primaryColor !== undefined;
    const wheels = [], frontWheels = [], brakeLights = [];
    const spec = () => getVehicleSpec(type);
    function assertAlive() {
        if (destroyed) throw new Error("This vehicle has been disposed.");
    }

    function applyCustomization(targetVisual, targetMaterials, targetVisualResources, targetVinylResources, targetVariants, targetUvScale) {
        return applyVehicleCustomization({
            THREE,
            root: targetVisual,
            materials: targetMaterials,
            customization,
            quality,
            resourceScope: targetVisualResources,
            variants: targetVariants,
            vinylScope: targetVinylResources,
            uvScale: targetUvScale,
        });
    }

    function addLimb(group, start, end, radius, material) {
        const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), direction = b.clone().sub(a);
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, direction.length(), 10), material);
        limb.position.copy(a).lerp(b, 0.5); limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
        limb.castShadow = true; group.add(limb); return limb;
    }

    function buildCockpit() {
        const carbon = new THREE.MeshStandardMaterial({ color: 0x11191f, metalness: 0.55, roughness: 0.28 });
        const rubber = new THREE.MeshStandardMaterial({ color: 0x080b0d, roughness: 0.84 });
        const skin = new THREE.MeshStandardMaterial({ color: 0xc4815e, roughness: 0.72 });
        const suit = new THREE.MeshStandardMaterial({ color: 0x183541, metalness: 0.15, roughness: 0.75 });
        const glass = new THREE.MeshStandardMaterial({ color: 0x163c4a, emissive: 0x06202a, emissiveIntensity: 0.9, metalness: 0.35, roughness: 0.18 });
        const display = new THREE.MeshStandardMaterial({ color: 0x061014, emissive: 0x00d6ee, emissiveIntensity: 0.55, metalness: 0.15, roughness: 0.22 });

        const wheel = new THREE.Group(); wheel.position.set(0, 0.82, 0.82); cockpit.add(wheel);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 10, 32), rubber); wheel.add(rim);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 16), carbon); hub.rotation.x = Math.PI / 2; wheel.add(hub);
        for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
            const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.58, 0.055), carbon); spoke.rotation.z = angle; wheel.add(spoke);
        }
        const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8), skin); leftHand.position.set(-0.255, 0.92, 0.82); wheel.add(leftHand);
        const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8), skin); rightHand.position.set(0.255, 0.92, 0.82); wheel.add(rightHand);
        addLimb(wheel, [-0.48, 0.53, 0.34], [-0.255, 0.92, 0.82], 0.075, suit);
        addLimb(wheel, [0.48, 0.53, 0.34], [0.255, 0.92, 0.82], 0.075, suit);

        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.18), carbon); dash.position.set(0, 0.68, 1.12); dash.rotation.x = -0.16; cockpit.add(dash);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.025), display); screen.position.set(0, 0.76, 1.025); screen.rotation.x = -0.16; cockpit.add(screen);
        const screenEdge = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.22, 0.035), carbon); screenEdge.position.set(0, 0.76, 1.045); screenEdge.rotation.x = -0.16; cockpit.add(screenEdge); screenEdge.renderOrder = 1; screen.renderOrder = 2;

        for (const side of [-1, 1]) {
            const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.045), glass); mirror.position.set(side * 0.9, 1.13, 0.68); mirror.rotation.z = side * 0.11; cockpit.add(mirror);
            const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.42), carbon); mirrorArm.position.set(side * 0.72, 1.03, 0.72); mirrorArm.rotation.y = side * 0.38; cockpit.add(mirrorArm);
        }

        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 8, 28, Math.PI), carbon); halo.position.set(0, 1.45, 1.02); halo.rotation.x = Math.PI / 2; cockpit.add(halo);
        addLimb(cockpit, [-0.62, 0.72, 1.05], [-0.62, 1.42, 1.05], 0.035, carbon);
        addLimb(cockpit, [0.62, 0.72, 1.05], [0.62, 1.42, 1.05], 0.035, carbon);
        addLimb(cockpit, [-0.62, 1.42, 1.05], [0, 1.58, 1.05], 0.035, carbon);
        addLimb(cockpit, [0.62, 1.42, 1.05], [0, 1.58, 1.05], 0.035, carbon);
        cockpit.userData.steeringWheel = wheel;
        lifetimeResources.track(cockpit);
    }

    function prepareVisual(nextType, nextModel, nextModelConfig) {
        assertAlive();
        const targetVisual = new THREE.Group();
        const targetVisualResources = new ResourceScope();
        const targetVinylResources = new ResourceScope();
        const targetVariants = new Map();
        const targetWheels = [];
        const targetFrontWheels = [];
        const targetBrakeLights = [];
        let targetBodyMesh = null;
        let targetVinylUvScale = [1, 1];

        try {
            const targetMaterials = createVehicleMaterials(THREE, {
                type: getVehicleDefinition(nextType).materialProfile || nextType,
                color: getVehicleSpec(nextType).color,
                quality,
                trackTexture: trackSharedTexture,
                trackMaterial: trackSharedResource,
            });
            targetVisualResources.track(targetMaterials.details);
            if (nextModel) {
                const adapted = addVehicleModel(
                    THREE, nextModel, targetVisual, targetMaterials, quality, targetBrakeLights, true, nextModelConfig,
                );
                targetBodyMesh = adapted.body;
                targetWheels.push(...adapted.wheels);
                targetFrontWheels.push(...adapted.frontWheels);
            } else {
                const roadCar = buildRoadCar(THREE, targetVisual, nextType, targetMaterials, targetBrakeLights);
                targetVinylUvScale = roadCar ? [0.25, 0.25] : [1, 1];
                if (!roadCar) {
                    const bodyShape = new THREE.Shape();
                    bodyShape.moveTo(-0.77, -2.28); bodyShape.lineTo(0.77, -2.28); bodyShape.lineTo(1.02, -1.82); bodyShape.lineTo(1.12, -1.05); bodyShape.lineTo(1.08, 1.45); bodyShape.lineTo(0.82, 2.18); bodyShape.lineTo(-0.82, 2.18); bodyShape.lineTo(-1.08, 1.45); bodyShape.lineTo(-1.12, -1.05); bodyShape.lineTo(-1.02, -1.82); bodyShape.closePath();
                    const bodyGeometry = new THREE.ExtrudeGeometry(bodyShape, { depth: 0.62, bevelEnabled: true, bevelSegments: quality === "low" ? 1 : 3, steps: 1, bevelSize: 0.09, bevelThickness: 0.09 });
                    bodyGeometry.translate(0, 0, -0.31);
                    bodyGeometry.rotateX(-Math.PI / 2);
                    const body = new THREE.Mesh(bodyGeometry, targetMaterials.paint);
                    body.position.y = 0.55;
                    body.castShadow = true;
                    body.receiveShadow = true;
                    targetVisual.add(body);
                    targetBodyMesh = body;
                    const cabinShape = new THREE.Shape();
                    cabinShape.moveTo(-0.64, -0.67); cabinShape.lineTo(0.64, -0.67); cabinShape.lineTo(0.72, -0.32); cabinShape.lineTo(0.65, 0.68); cabinShape.lineTo(0.48, 1.05); cabinShape.lineTo(-0.48, 1.05); cabinShape.lineTo(-0.65, 0.68); cabinShape.lineTo(-0.72, -0.32); cabinShape.closePath();
                    const cabinGeometry = new THREE.ExtrudeGeometry(cabinShape, { depth: 0.72, bevelEnabled: true, bevelSegments: quality === "low" ? 1 : 2, steps: 1, bevelSize: 0.08, bevelThickness: 0.08 });
                    cabinGeometry.translate(0, 0, -0.36);
                    cabinGeometry.rotateX(-Math.PI / 2);
                    const cabin = new THREE.Mesh(cabinGeometry, new THREE.MeshPhysicalMaterial({
                        color: 0x1a3a4b,
                        metalness: 0.05,
                        roughness: quality === "low" ? 0.24 : 0.16,
                        clearcoat: 1,
                        clearcoatRoughness: 0.08,
                        transparent: true,
                        opacity: 0.66,
                        depthWrite: false,
                    }));
                    cabin.position.y = 1.02;
                    cabin.castShadow = true;
                    targetVisual.add(cabin);
                    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.035, 0.74), targetMaterials.paint);
                    hood.position.set(0, 1.2, -1.33);
                    targetVisual.add(hood);
                    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.22), new THREE.MeshStandardMaterial({ color: 0x171c22, metalness: 0.52, roughness: 0.3 }));
                    bumper.position.set(0, 0.43, -2.26);
                    targetVisual.add(bumper);
                }
                for (const x of [-1, 1]) for (const z of [-1.46, 1.46]) {
                    const wheel = new THREE.Group();
                    wheel.position.set(x * 1.17, 0.46, z);
                    targetVisual.add(wheel);
                    if (roadCar) wheel.position.x = x * (nextType === "corolla" ? 0.86 : 0.94);
                    alloyWheel(THREE, wheel, x, 0.29, 0.21, targetMaterials.alloy);
                    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.34, quality === "low" ? 14 : 24), targetMaterials.rubber);
                    tire.rotation.z = Math.PI / 2;
                    tire.castShadow = true;
                    wheel.add(tire);
                    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.39, quality === "low" ? 10 : 18), targetMaterials.alloy);
                    hub.rotation.z = Math.PI / 2;
                    wheel.add(hub);
                    targetWheels.push(wheel);
                    if (z < 0) targetFrontWheels.push(wheel);
                }
                if (!roadCar) {
                    for (const x of [-0.72, 0.72]) {
                        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.13, 0.045), new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffd890, emissiveIntensity: 1.5 }));
                        lamp.position.set(x, 0.84, -2.22);
                        targetVisual.add(lamp);
                        const tailMaterial = new THREE.MeshStandardMaterial({ color: 0xe22e25, emissive: 0x5a0805, emissiveIntensity: 0.8 });
                        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.04), tailMaterial);
                        tail.position.set(x, 0.78, 2.2);
                        targetVisual.add(tail);
                        targetBrakeLights.push(tailMaterial);
                    }
                    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.25), targetMaterials.carbon);
                    spoiler.position.set(0, 1.3, 1.98);
                    spoiler.castShadow = true;
                    targetVisual.add(spoiler);
                }
            }
            const targetVinylScope = applyCustomization(
                targetVisual, targetMaterials, targetVisualResources, targetVinylResources,
                targetVariants, targetVinylUvScale,
            );
            targetVisualResources.track(targetVisual);
            return {
                targetVisual,
                targetVisualResources,
                targetVinylResources: targetVinylScope,
                targetVariants,
                targetWheels,
                targetFrontWheels,
                targetBrakeLights,
                targetBodyMesh,
                targetMaterials,
                targetVinylUvScale,
            };
        } catch (error) {
            targetVinylResources.dispose();
            targetVisualResources.dispose();
            throw error;
        }
    }

    function build(nextType = type, nextModel = vehicleModel, nextModelConfig = vehicleModelConfig) {
        const prepared = prepareVisual(nextType, nextModel, nextModelConfig);
        visualResources.dispose();
        vinylResources.dispose();
        while (visual.children.length) visual.remove(visual.children[0]);
        for (const child of [...prepared.targetVisual.children]) visual.add(child);
        visualResources = prepared.targetVisualResources;
        vinylResources = prepared.targetVinylResources;
        materialVariants = prepared.targetVariants;
        wheels.splice(0, wheels.length, ...prepared.targetWheels);
        frontWheels.splice(0, frontWheels.length, ...prepared.targetFrontWheels);
        brakeLights.splice(0, brakeLights.length, ...prepared.targetBrakeLights);
        bodyMesh = prepared.targetBodyMesh;
        materials = prepared.targetMaterials;
        bodyMaterial = prepared.targetMaterials.paint;
        vinylUvScale = prepared.targetVinylUvScale;
        type = nextType;
        vehicleModel = nextModel;
        vehicleModelConfig = nextModelConfig;
    }
    buildCockpit();
    build(type, vehicleModel, vehicleModelConfig);
    return {
        root, visual, cockpit, wheels, frontWheels, brakeLights,
        get customization() {
            assertAlive();
            return { ...customization, vinyl: customization.vinyl ? { ...customization.vinyl } : null };
        },
        setCustomization(patch) {
            assertAlive();
            customization = mergeVehicleCustomization(customization, patch);
            if (patch.primaryColor !== undefined) hasCustomPrimaryColor = true;
            vinylResources = applyCustomization(
                visual, materials, visualResources, vinylResources, materialVariants, vinylUvScale,
            );
        },
        resetCustomization() {
            assertAlive();
            customization = createDefaultVehicleCustomization(getVehicleSpec(type).color);
            hasCustomPrimaryColor = false;
            vinylResources = applyCustomization(
                visual, materials, visualResources, vinylResources, materialVariants, vinylUvScale,
            );
        },
        setModel(template, modelConfig = null) {
            assertAlive();
            if (vehicleModel === template && vehicleModelConfig === modelConfig) return;
            build(type, template, modelConfig);
        },
        setTypeAndModel(next, template, modelConfig = null) {
            assertAlive();
            getVehicleDefinition(next);
            if (type === next && vehicleModel === template && vehicleModelConfig === modelConfig) return;
            const previousCustomization = customization;
            if (!hasCustomPrimaryColor) customization.primaryColor = getVehicleSpec(next).color;
            try {
                build(next, template, modelConfig);
            } catch (error) {
                customization = previousCustomization;
                throw error;
            }
        },
        showDamage(strong, contact) {
            assertAlive();
            const body = bodyMesh;
            if (!body || !strong || body.userData.dented) return;
            const geometry = body.geometry, points = geometry.attributes.position;
            const local = body.worldToLocal(contact.clone());
            const center = new THREE.Vector3(THREE.MathUtils.clamp(local.x, -1, 1), 0, THREE.MathUtils.clamp(local.z, -2, 2));
            body.userData.original = points.array.slice();
            for (let i = 0; i < points.count; i++) {
                const x = points.getX(i), z = points.getZ(i);
                const weight = Math.max(0, 1 - Math.hypot(x - center.x, z - center.z) / 1.65);
                points.setXYZ(i, x * (1 - 0.32 * weight), points.getY(i) + 0.16 * weight, z * (1 - 0.24 * weight));
            }
            points.needsUpdate = true;
            geometry.computeVertexNormals();
            body.userData.dented = true;
        },
        clearDamage() {
            assertAlive();
            const body = bodyMesh;
            if (!body?.userData.dented) return;
            const points = body.geometry.attributes.position;
            points.array.set(body.userData.original);
            points.needsUpdate = true;
            body.geometry.computeVertexNormals();
            body.userData.dented = false;
        },
        get spec() { assertAlive(); return spec(); },
        get vehicleId() { assertAlive(); return type; },
        setType(next) {
            assertAlive();
            if (type === next) return;
            getVehicleDefinition(next);
            const previousCustomization = customization;
            if (!hasCustomPrimaryColor) customization.primaryColor = getVehicleSpec(next).color;
            try {
                build(next, vehicleModel, vehicleModelConfig);
            } catch (error) {
                customization = previousCustomization;
                throw error;
            }
        },
        setQuality(next) { assertAlive(); if (quality === next) return; quality = next; build(); },
        updateVisual(dt, { steer = 0, speed = 0, braking = false, acceleration = 0, elapsed = 0 }) {
            assertAlive();
            cockpit.userData.steeringWheel.rotation.z = THREE.MathUtils.damp(cockpit.userData.steeringWheel.rotation.z, -steer * 0.55, 8, dt);
            for (const wheel of wheels) wheel.rotation.x -= speed * dt / 0.43;
            for (const wheel of frontWheels) wheel.rotation.y = steer * 0.24;
            const stopping = braking || acceleration < -0.6;
            for (const material of brakeLights) material.emissiveIntensity = stopping ? 6 : 0.5;
            brakeGlow(THREE, root, 1, stopping && visual.visible);
        },
        dispose() {
            if (destroyed) return;
            destroyed = true;
            root.parent?.remove(root);
            visualResources.dispose();
            vinylResources.dispose();
            lifetimeResources.dispose();
            visual.clear();
            cockpit.clear();
            wheels.length = 0;
            frontWheels.length = 0;
            brakeLights.length = 0;
            delete root.userData.resourceScope;
            delete root.userData.stopGlows;
            delete root.userData.roadBeams;
            delete cockpit.userData.steeringWheel;
            root.clear();
            bodyMaterial = null;
            bodyMesh = null;
        },
    };
}
export function createRivalCar({
    THREE, world, color, type = "gtr", quality = "high", customization: initialCustomization = {}, vehicleModel,
}) {
    getVehicleDefinition(type);
    const group = new THREE.Group();
    group.userData.wheels = [];
    group.userData.brakes = [];
    group.userData.disposed = false;
    const visual = new THREE.Group();
    group.add(visual);
    const lifetimeResources = new ResourceScope();
    group.userData.resourceScope = lifetimeResources;
    let visualResources = new ResourceScope();
    let vinylResources = new ResourceScope();
    let materials;
    let materialVariants = new Map();
    let vinylUvScale = [0.25, 0.25];
    let vehicleModelConfig = null;
    let customization = mergeVehicleCustomization(createDefaultVehicleCustomization(color), initialCustomization);
    let destroyed = false;
    function assertAlive() {
        if (destroyed) throw new Error("This vehicle has been disposed.");
    }
    function applyCustomization() {
        vinylResources = applyVehicleCustomization({
            THREE,
            root: visual,
            materials,
            customization,
            quality,
            resourceScope: visualResources,
            variants: materialVariants,
            vinylScope: vinylResources,
            uvScale: vinylUvScale,
        });
    }
    function build() {
        assertAlive();
        visualResources.dispose();
        vinylResources.dispose();
        visual.clear();
        visualResources = new ResourceScope();
        vinylResources = new ResourceScope();
        materialVariants = new Map();
        group.userData.wheels.length = 0;
        group.userData.brakes.length = 0;
        materials = createVehicleMaterials(THREE, {
            type: getVehicleDefinition(type).materialProfile || type, color, quality,
            trackTexture: trackSharedTexture,
            trackMaterial: trackSharedResource,
        });
        visualResources.track(materials.details);
        if (vehicleModel) {
            const adapted = addVehicleModel(
                THREE, vehicleModel, visual, materials, quality, group.userData.brakes, false, vehicleModelConfig,
            );
            group.userData.wheels.push(...adapted.wheels);
            vinylUvScale = [1, 1];
        } else {
            const roadCar = buildRoadCar(THREE, visual, type, materials, group.userData.brakes);
            vinylUvScale = roadCar ? [0.25, 0.25] : [1, 1];
            for (const side of [-1, 1]) for (const axle of [-1.46, 1.46]) {
                const geometry = new THREE.CylinderGeometry(.43, .43, .33, quality === "low" ? 14 : 24);
                geometry.rotateZ(Math.PI / 2);
                const wheel = new THREE.Mesh(geometry, materials.rubber);
                wheel.position.set(side * (type === "corolla" ? .86 : .94), .44, axle);
                alloyWheel(THREE, wheel, side, .28, .17, materials.alloy);
                visual.add(wheel); group.userData.wheels.push(wheel);
            }
        }
        applyCustomization();
        visualResources.track(visual);
    }
    build();
    world.add(group);
    Object.defineProperty(group, "customization", {
        get() {
            assertAlive();
            return { ...customization, vinyl: customization.vinyl ? { ...customization.vinyl } : null };
        },
    });
    group.setCustomization = (patch) => {
        assertAlive();
        customization = mergeVehicleCustomization(customization, patch);
        applyCustomization();
    };
    group.resetCustomization = () => {
        assertAlive();
        customization = createDefaultVehicleCustomization(color);
        applyCustomization();
    };
    group.setModel = (template, modelConfig = null) => {
        assertAlive();
        if (vehicleModel === template && vehicleModelConfig === modelConfig) return;
        vehicleModel = template;
        vehicleModelConfig = modelConfig;
        build();
    };
    group.setType = (next) => { assertAlive(); if (type === next) return; getVehicleDefinition(next); type = next; build(); };
    group.setQuality = (next) => { assertAlive(); if (quality === next) return; quality = next; build(); };
    Object.defineProperty(group, "vehicleId", { get() { assertAlive(); return type; } });
    group.dispose = () => {
        if (destroyed) return;
        destroyed = true;
        group.userData.disposed = true;
        group.parent?.remove(group);
        visualResources.dispose();
        vinylResources.dispose();
        lifetimeResources.dispose();
        visual.clear();
        group.clear();
        group.userData.wheels.length = 0;
        group.userData.brakes.length = 0;
        delete group.userData.resourceScope;
        delete group.userData.stopGlows;
        delete group.userData.roadBeams;
    };
    return group;
}
