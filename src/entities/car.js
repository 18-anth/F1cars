export const CAR_SPECS = {
    sport: { name: "Kukis GT", color: 0x05a9e8, max: 76, acc: 31, grip: 1.0, desc: "Deportivo equilibrado · aceleración y velocidad punta." },
    rally: { name: "Rally X", color: 0xff8b19, max: 65, acc: 26, grip: 1.28, desc: "Todoterreno · mejor agarre fuera del asfalto." },
    classic: { name: "Retro 68", color: 0xd83c35, max: 58, acc: 22, grip: 0.88, desc: "Clásico · derrapes divertidos y conducción relajada." },
};

function paintMaterial(THREE, color, quality) {
    if (quality === "low") return new THREE.MeshStandardMaterial({ color, metalness: 0.28, roughness: 0.42 });
    return new THREE.MeshPhysicalMaterial({ color, metalness: 0.48, roughness: 0.24, clearcoat: quality === "high" ? 1 : 0.6, clearcoatRoughness: 0.12, envMapIntensity: quality === "high" ? 1.15 : 0.8 });
}

export function createPlayerCar({ THREE, world, type = "sport", quality = "high" }) {
    const root = new THREE.Group(); world.add(root);
    const visual = new THREE.Group(); root.add(visual);
    const cockpit = new THREE.Group(); root.add(cockpit);
    let bodyMaterial;
    const wheels = [], frontWheels = [], brakeLights = [];
    const spec = () => CAR_SPECS[type];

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
    }

    function build() {
        while (visual.children.length) visual.remove(visual.children[0]);
        wheels.length = 0; frontWheels.length = 0; brakeLights.length = 0;
        bodyMaterial = paintMaterial(THREE, spec().color, quality);
        const bodyShape = new THREE.Shape();
        bodyShape.moveTo(-0.77, -2.28); bodyShape.lineTo(0.77, -2.28); bodyShape.lineTo(1.02, -1.82); bodyShape.lineTo(1.12, -1.05); bodyShape.lineTo(1.08, 1.45); bodyShape.lineTo(0.82, 2.18); bodyShape.lineTo(-0.82, 2.18); bodyShape.lineTo(-1.08, 1.45); bodyShape.lineTo(-1.12, -1.05); bodyShape.lineTo(-1.02, -1.82); bodyShape.closePath();
        const bodyGeometry = new THREE.ExtrudeGeometry(bodyShape, { depth: 0.62, bevelEnabled: true, bevelSegments: quality === "low" ? 1 : 3, steps: 1, bevelSize: 0.09, bevelThickness: 0.09 }); bodyGeometry.translate(0, 0, -0.31); bodyGeometry.rotateX(-Math.PI / 2);
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial); body.position.y = 0.55; body.castShadow = true; body.receiveShadow = true; visual.add(body);
        const cabinShape = new THREE.Shape(); cabinShape.moveTo(-0.64, -0.67); cabinShape.lineTo(0.64, -0.67); cabinShape.lineTo(0.72, -0.32); cabinShape.lineTo(0.65, 0.68); cabinShape.lineTo(0.48, 1.05); cabinShape.lineTo(-0.48, 1.05); cabinShape.lineTo(-0.65, 0.68); cabinShape.lineTo(-0.72, -0.32); cabinShape.closePath();
        const cabinGeometry = new THREE.ExtrudeGeometry(cabinShape, { depth: 0.72, bevelEnabled: true, bevelSegments: quality === "low" ? 1 : 2, steps: 1, bevelSize: 0.08, bevelThickness: 0.08 }); cabinGeometry.translate(0, 0, -0.36); cabinGeometry.rotateX(-Math.PI / 2);
        const cabin = new THREE.Mesh(cabinGeometry, new THREE.MeshStandardMaterial({ color: 0x1a3a4b, metalness: 0.38, roughness: quality === "low" ? 0.28 : 0.13 })); cabin.position.y = 1.02; cabin.castShadow = true; visual.add(cabin);
        const hood = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.035, 0.74), new THREE.MeshStandardMaterial({ color: spec().color, metalness: 0.38, roughness: 0.3 })); hood.position.set(0, 1.2, -1.33); visual.add(hood);
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.22), new THREE.MeshStandardMaterial({ color: 0x171c22, metalness: 0.52, roughness: 0.3 })); bumper.position.set(0, 0.43, -2.26); visual.add(bumper);
        const tireMat = new THREE.MeshStandardMaterial({ color: 0x111315, roughness: 0.93 }); const rimMat = new THREE.MeshStandardMaterial({ color: 0xadb9bf, metalness: 0.88, roughness: 0.2 });
        for (const x of [-1, 1]) for (const z of [-1.46, 1.46]) {
            const wheel = new THREE.Group(); wheel.position.set(x * 1.08, 0.46, z); visual.add(wheel);
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.34, quality === "low" ? 14 : 24), tireMat); tire.rotation.z = Math.PI / 2; tire.castShadow = true; wheel.add(tire);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.39, quality === "low" ? 10 : 18), rimMat); hub.rotation.z = Math.PI / 2; wheel.add(hub);
            wheels.push(wheel); if (z < 0) frontWheels.push(wheel);
        }
        for (const x of [-0.72, 0.72]) {
            const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.13, 0.045), new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffd890, emissiveIntensity: 1.5 })); lamp.position.set(x, 0.84, -2.22); visual.add(lamp);
            const tailMaterial = new THREE.MeshStandardMaterial({ color: 0xe22e25, emissive: 0x5a0805, emissiveIntensity: 0.8 });
            const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.04), tailMaterial); tail.position.set(x, 0.78, 2.2); visual.add(tail); brakeLights.push(tailMaterial);
        }
        const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.25), new THREE.MeshStandardMaterial({ color: 0x171a1d, metalness: 0.5, roughness: 0.3 })); spoiler.position.set(0, 1.3, 1.98); spoiler.castShadow = true; visual.add(spoiler);
    }
    buildCockpit();
    build();
    return {
        root, visual, cockpit, wheels, frontWheels, brakeLights,
        get spec() { return spec(); },
        setType(next) { type = next; build(); },
        setQuality(next) { quality = next; build(); },
        updateVisual(dt, { steer = 0, speed = 0, braking = false, acceleration = 0, elapsed = 0 }) {
            visual.position.y = Math.sin(elapsed * (9 + Math.abs(speed) * 0.2)) * Math.min(Math.abs(speed) / 76, 1) * 0.025;
            visual.rotation.z = THREE.MathUtils.damp(visual.rotation.z, -steer * Math.min(Math.abs(speed) / 18, 1) * 0.09, 5, dt);
            visual.rotation.x = THREE.MathUtils.damp(visual.rotation.x, THREE.MathUtils.clamp(-acceleration * 0.0018, -0.08, 0.08), 6, dt);
            cockpit.userData.steeringWheel.rotation.z = THREE.MathUtils.damp(cockpit.userData.steeringWheel.rotation.z, -steer * 0.55, 8, dt);
            for (const wheel of wheels) wheel.rotation.x -= speed * dt * 0.11;
            for (const wheel of frontWheels) wheel.rotation.y = steer * 0.24;
            for (const material of brakeLights) material.emissiveIntensity = braking ? 3.2 : 0.8;
        },
    };
}

export function createRivalCar({ THREE, world, color, quality = "high" }) {
    const group = new THREE.Group();
    group.userData.wheels = [];
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 3.5), paintMaterial(THREE, color, quality)); body.position.y = 0.48; body.castShadow = true; group.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.57, 1.62), new THREE.MeshStandardMaterial({ color: 0x183044, metalness: 0.42, roughness: 0.16 })); cabin.position.set(0, 1.02, 0.05); group.add(cabin);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.95 });
    for (const x of [-1, 1]) for (const z of [-1.15, 1.15]) { const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.3, quality === "low" ? 12 : 18), wheelMat); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.4, z); group.add(wheel); group.userData.wheels.push(wheel); }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.25), new THREE.MeshStandardMaterial({ color: 0x1b2024, metalness: 0.4, roughness: 0.3 })); wing.position.set(0, 1.15, 1.78); group.add(wing); world.add(group);
    return group;
}
