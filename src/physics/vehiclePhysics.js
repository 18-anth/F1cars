import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";

const GRAVITY = 9.81;
const PHYSICS_TUNES = {
    "Kukis GT": { mass: 1180, wheelBase: 2.7, drag: 0.0022, rolling: 0.018, brake: 38 },
    "Rally X": { mass: 1320, wheelBase: 2.8, drag: 0.0028, rolling: 0.022, brake: 35 },
    "Retro 68": { mass: 1080, wheelBase: 2.5, drag: 0.0032, rolling: 0.026, brake: 32 },
};

function dampAngle(current, target, lambda, dt) {
    let delta = (target - current + Math.PI) % (Math.PI * 2) - Math.PI;
    if (delta < -Math.PI) delta += Math.PI * 2;
    return current + delta * (1 - Math.exp(-lambda * dt));
}

export class VehiclePhysics {
    constructor({ track, player, rivals, input, camera, particles, difficulty, onImpact, onCrash, onAudio, onToast }) {
        this.track = track; this.player = player; this.rivals = rivals; this.input = input; this.camera = camera; this.particles = particles; this.difficulty = difficulty; this.onImpact = onImpact; this.onCrash = onCrash; this.onAudio = onAudio; this.onToast = onToast;
        this.position = new THREE.Vector3(); this.velocityVector = new THREE.Vector3(); this.velocity = 0; this.steer = 0; this.yaw = 0; this.distance = 0; this.elapsed = 0; this.lap = 1; this.previousT = 0; this.started = false; this.impactCooldown = 0; this.recovery = 0; this.lastAcceleration = 0;
    }

    setTrack(track) { this.track = track; this.reset(); }
    reset() { this.position.copy(this.track.trackPoint(0.01, 0, 0.025)); this.velocityVector.set(0, 0, 0); this.velocity = 0; this.steer = 0; this.yaw = Math.atan2(this.track.route.getTangentAt(0.01).x, this.track.route.getTangentAt(0.01).z); this.distance = 0; this.elapsed = 0; this.lap = 1; this.previousT = 0; this.impactCooldown = 0; this.recovery = 0; this.player.root.position.copy(this.position); this.player.root.rotation.y = this.yaw; this.player.visual.position.y = 0; this.player.visual.rotation.set(0, Math.PI, 0); }
    start() { this.reset(); this.started = true; }
    stop() { this.started = false; this.velocityVector.set(0, 0, 0); this.velocity = 0; }
    forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
    right() { return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
    tune() { return PHYSICS_TUNES[this.player.spec.name] || PHYSICS_TUNES["Kukis GT"]; }
    syncSpeed() { this.velocity = this.velocityVector.dot(this.forward()); return this.velocity; }

    impact(position, normal, speed, kind = "wall") {
        if (this.impactCooldown > 0) return;
        const incoming = Math.max(Math.abs(speed), this.velocityVector.length()), approach = Math.abs(this.velocityVector.dot(normal)), relativeSpeed = kind === "rival" ? incoming + 12 : incoming, strong = relativeSpeed >= 46 || (relativeSpeed >= 31 && approach >= 0.62);
        this.impactCooldown = strong ? 0.28 : 0.16; this.recovery = strong ? 0.82 : 0.28;
        const reflected = this.velocityVector.clone().sub(normal.clone().multiplyScalar(2 * this.velocityVector.dot(normal))); this.velocityVector.copy(reflected);
        const reflectedDirection = this.velocityVector.lengthSq() > 0.01 ? this.velocityVector.clone().normalize() : normal.clone(); this.yaw = Math.atan2(reflectedDirection.x, reflectedDirection.z);
        const tangential = 1 - approach, spinSign = Math.sign(this.steer || normal.x || 1); this.yaw += spinSign * tangential * (strong ? 0.34 : 0.14);
        const restitution = kind === "rival" ? (strong ? 0.58 : 0.72) : (strong ? 0.34 : 0.58); this.velocityVector.multiplyScalar(restitution * (strong ? 0.78 : 0.88));
        if (this.velocityVector.length() < (strong ? 7 : 3)) this.velocityVector.copy(this.forward()).multiplyScalar(strong ? 7 : 3);
        this.position.addScaledVector(normal, strong ? 1.05 : 0.55); this.syncSpeed();
        const strength = strong ? Math.min(0.52, 0.24 + incoming / 150) : Math.min(0.18, 0.05 + incoming / 300);
        this.onAudio?.({ type: "impact", position, normal, speed: incoming, strong, kind }); if (this.onCrash) this.onCrash({ position, normal, speed: incoming, strong, kind }); else this.particles?.emitImpact(position, normal, incoming, strong); this.onImpact?.(strength, normal, strong);
        this.onToast?.(strong ? "¡CHOQUE FUERTE! Rebote y recuperación." : kind === "rival" ? "¡Toque! Desvío controlado." : "¡Roce! El coche recupera la trazada.");
    }

    collideWithTrack(road) {
        if (Math.abs(road.offset) <= this.track.TRACK_WIDTH * 0.5 + 0.8 || Math.abs(this.velocity) < 4) return;
        const frame = this.track.trackFrame(road.t), normal = frame.normal.clone().multiplyScalar(Math.sign(road.offset) || 1), impactPoint = this.track.trackPoint(road.t, Math.sign(road.offset) * (this.track.TRACK_WIDTH * 0.5 + 1.1), 0.14);
        this.position.copy(this.track.trackPoint(road.t, Math.sign(road.offset) * (this.track.TRACK_WIDTH * 0.5 - 0.2), 0.025)); this.impact(impactPoint, normal, this.velocity, "wall");
    }

    collideWithRivals() {
        if (this.impactCooldown > 0) return;
        for (const rival of this.rivals) { const dx = this.position.x - rival.mesh.position.x, dz = this.position.z - rival.mesh.position.z, distance = Math.hypot(dx, dz); if (distance > 3.5 || distance < 0.001) continue; const normal = new THREE.Vector3(dx / distance, 0, dz / distance), point = this.position.clone().lerp(rival.mesh.position, 0.5); point.y += 0.55; this.position.addScaledVector(normal, 3.6 - distance); this.impact(point, normal, this.velocity, "rival"); break; }
    }

    update(dt, weather = "sun") {
        if (!this.started) return this.snapshot();
        this.elapsed += dt; this.impactCooldown = Math.max(0, this.impactCooldown - dt); this.recovery = Math.max(0, this.recovery - dt);
        const controls = this.input.state(); this.input.consumeLatency(); const wet = weather === "rain"; const spec = this.player.spec; const tune = this.tune(); const frameRoad = this.track.getRoadDistance(this.position); const frame = this.track.trackFrame(frameRoad.t); const tangent = frame.tan.clone().normalize(); const grade = Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z)); const forward = this.forward(); const right = this.right(); const speedBefore = this.velocityVector.dot(forward);
        const normalForce = tune.mass * GRAVITY * Math.max(0.35, Math.cos(grade)); const surfaceGrip = wet ? 0.72 : 1; const weightTransfer = THREE.MathUtils.clamp(this.lastAcceleration * 0.018, -0.22, 0.22); const tractionLimit = normalForce * spec.grip * surfaceGrip * (1 - weightTransfer * 0.2);
        const throttleForce = controls.throttle ? tune.mass * spec.acc : 0; const brakeForce = controls.brake ? tune.mass * tune.brake : controls.handbrake ? tune.mass * 13 : 0; const sign = Math.sign(speedBefore || 1); const rollingForce = sign * tune.mass * tune.rolling; const gravityForce = -tune.mass * GRAVITY * Math.sin(grade); const aeroForce = -sign * tune.drag * speedBefore * speedBefore; const requestedForce = throttleForce - sign * brakeForce - rollingForce + gravityForce + aeroForce; const longitudinalForce = THREE.MathUtils.clamp(requestedForce, -tractionLimit, tractionLimit);
        this.velocityVector.addScaledVector(forward, longitudinalForce / tune.mass * dt);
        const inputSteer = (controls.left ? 1 : 0) - (controls.right ? 1 : 0); this.steer = THREE.MathUtils.damp(this.steer, inputSteer, controls.handbrake ? 8 : 5.2, dt); const speedFactor = THREE.MathUtils.clamp(Math.abs(speedBefore) / 18, 0, 1); this.yaw += this.steer * speedFactor * dt * (speedBefore >= 0 ? 1 : -1) * Math.min(1.55, Math.abs(speedBefore) / tune.wheelBase) * 0.42;
        const lateralSpeed = this.velocityVector.dot(right); const lateralForce = THREE.MathUtils.clamp(-lateralSpeed * tune.mass * (wet ? 4.2 : 6.5) * spec.grip, -tractionLimit, tractionLimit); this.velocityVector.addScaledVector(right, lateralForce / tune.mass * dt);
        const drag = THREE.MathUtils.clamp(tune.drag * this.velocityVector.length(), 0, 0.22); this.velocityVector.multiplyScalar(1 - drag * dt); const maxSpeed = spec.max * (wet ? 0.9 : 1); if (this.velocityVector.length() > maxSpeed) this.velocityVector.setLength(maxSpeed);
        this.syncSpeed(); this.position.addScaledVector(this.velocityVector, dt); const road = this.track.getRoadDistance(this.position); this.collideWithTrack(road); this.syncSpeed(); if (road.d > 10) this.velocityVector.multiplyScalar(Math.max(0, 1 - (spec.name === "Rally X" ? 0.12 : 0.26) * dt)); else if (wet) this.velocityVector.multiplyScalar(1 - 0.018 * dt); this.collideWithRivals();
        const correctedRoad = this.track.getRoadDistance(this.position); if (this.recovery > 0.2 && Math.abs(this.velocity) < 34) { const recoveryTangent = this.track.route.getTangentAt(correctedRoad.t); this.yaw = dampAngle(this.yaw, Math.atan2(recoveryTangent.x, recoveryTangent.z), 1.8, dt); }
        this.syncSpeed(); this.position.y = correctedRoad.y - 0.02; this.player.root.position.copy(this.position); this.player.root.rotation.y = this.yaw; this.lastAcceleration = (this.velocity - speedBefore) / Math.max(dt, 0.001); this.player.updateVisual(dt, { steer: this.steer, speed: this.velocity, braking: controls.brake || controls.handbrake, acceleration: this.lastAcceleration, elapsed: this.elapsed });
        this.distance += Math.abs(this.velocity * dt); if (correctedRoad.t < this.previousT - 0.55 && Math.abs(this.velocity) > 5) this.lap++; this.previousT = correctedRoad.t; if (this.lap > 3) { this.lap = 1; this.onToast?.("¡Tres vueltas completadas! Sigue explorando."); }
        this.camera.update(dt, { position: this.position, forward: this.forward(), speed: this.velocity }); return this.snapshot(correctedRoad);
    }

    snapshot(road = this.track.getRoadDistance(this.position)) { return { speed: Math.abs(this.velocity), gear: this.velocity < 0 ? "R" : Math.min(6, 1 + Math.floor(Math.abs(this.velocity) / 13)), distance: this.distance, clock: this.elapsed, road, position: this.position, velocity: this.velocity, steer: this.steer }; }
}
