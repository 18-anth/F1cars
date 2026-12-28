import { groundVehicle, carContact } from "./contact.js";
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
    reset() { this.player.clearDamage(); this.position.copy(this.track.trackPoint(0.01, 0, 0.025)); this.velocityVector.set(0, 0, 0); this.velocity = 0; this.steer = 0; this.yaw = Math.atan2(this.track.route.getTangentAt(0.01).x, this.track.route.getTangentAt(0.01).z); this.distance = 0; this.elapsed = 0; this.lap = 1; this.previousT = 0; this.impactCooldown = 0; this.recovery = 0; this.player.root.position.copy(this.position); this.player.root.rotation.y = this.yaw; this.player.visual.position.y = 0; this.player.visual.rotation.set(0, Math.PI, 0); }
    start() { this.reset(); this.started = true; }
    stop() { this.started = false; this.velocityVector.set(0, 0, 0); this.velocity = 0; }
    forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
    right() { return new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
    tune() { return PHYSICS_TUNES[this.player.spec.name] || PHYSICS_TUNES["Kukis GT"]; }
    syncSpeed() { this.velocity = this.velocityVector.dot(this.forward()); return this.velocity; }

    impact(position, normal, speed, kind = "wall") {
        if (this.impactCooldown > 0) return;
        const incoming = Math.abs(speed), approach = Math.abs(this.velocityVector.dot(normal));
        const strong = kind === "wall" ? approach >= 16 : incoming >= 31;
        this.impactCooldown = strong ? 0.28 : 0.16; this.recovery = strong ? 0.82 : 0.28;
        const normalSpeed = this.velocityVector.dot(normal);
        this.velocityVector.addScaledVector(normal, -normalSpeed);
        this.velocityVector.multiplyScalar(strong ? 0.22 : kind === "wall" ? 0.96 : 0.75);
        if (this.velocityVector.dot(this.forward()) < 0.4) this.velocityVector.set(0, 0, 0);
        this.player.showDamage(strong, position);
        this.syncSpeed();
        const strength = strong ? Math.min(0.52, 0.24 + incoming / 150) : Math.min(0.18, 0.05 + incoming / 300);
        this.onAudio?.({ type: "impact", position, normal, speed: incoming, strong, kind }); if (this.onCrash) this.onCrash({ position, normal, speed: incoming, strong, kind }); else this.particles?.emitImpact(position, normal, incoming, strong); this.onImpact?.(strength, normal, strong);
        this.onToast?.(strong ? "¡CHOQUE FUERTE! Carrocería dañada." : kind === "rival" ? "¡Toque! Desvío controlado." : "¡Roce! El coche recupera la trazada.");
    }

    collideWithTrack(road) {
        const limit = this.track.wallOffset;
        if (Math.abs(road.offset) < limit - 3) return road;
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        for (let pass = 0; pass < 4; pass++) {
            let deepest = 0, hit;
            for (const x of [-1.38, 1.38]) for (const z of [-2.45, 2.45]) {
                const corner = {x:this.position.x+c*x+s*z, z:this.position.z-s*x+c*z};
                const sample = this.track.getRoadDistance(corner);
                const depth = Math.abs(sample.offset) - limit;
                if (depth > deepest) { deepest = depth; hit = sample; }
            }
            if (!hit) break;
            const side = Math.sign(hit.offset);
            const normal = this.track.trackFrame(hit.t).normal.multiplyScalar(side);
            this.position.addScaledVector(normal, -(deepest + 0.025));
            const outward = this.velocityVector.dot(normal);
            if (outward > 1 && !this.impactCooldown) {
                this.impact(this.track.trackPoint(hit.t, side*limit, .45), normal, this.velocityVector.length());
            }
            const remaining = this.velocityVector.dot(normal);
            if (remaining > 0) this.velocityVector.addScaledVector(normal, -remaining);
        }
        return this.track.getRoadDistance(this.position);
    }

    collideWithRivals() {
        for (const rival of this.rivals) {
            if (rival.mesh.userData.disposed) continue;
            const p=rival.mesh.position;
            const contact=carContact(this.position.x-p.x,this.position.z-p.z,this.yaw,rival.heading);
            if (!contact || Math.abs(this.position.y-p.y)>2) continue;
            const normal=new THREE.Vector3(contact.x,0,contact.z);
            const closing=(rival.vx-this.velocityVector.x)*normal.x+(rival.vz-this.velocityVector.z)*normal.z;
            const point=this.position.clone().lerp(p,.5); point.y+=.55;
            this.position.addScaledVector(normal,contact.depth+.001);
            if (closing<=0) continue;
            this.impact(point,normal,closing,"rival");
            const relative=(rival.vx-this.velocityVector.x)*normal.x+(rival.vz-this.velocityVector.z)*normal.z;
            this.velocityVector.addScaledVector(normal,Math.max(0,relative));
            rival.contactBrake=.55;
        }
    }

    update(dt, weather = "sun") {
        if (!this.started) return this.snapshot();
        this.elapsed += dt; this.impactCooldown = Math.max(0, this.impactCooldown - dt); this.recovery = Math.max(0, this.recovery - dt);
        const controls = this.input.state(); this.input.consumeLatency(); const wet = weather === "rain"; const spec = this.player.spec; const tune = this.tune(); const frameRoad = this.track.getRoadDistance(this.position); const frame = this.track.trackFrame(frameRoad.t); const tangent = frame.tan.clone().normalize(); const grade = Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z)); const forward = this.forward(); const right = this.right(); const speedBefore = this.velocityVector.dot(forward);
        const normalForce = tune.mass * GRAVITY * Math.max(0.35, Math.cos(grade)); const surfaceGrip = wet ? 0.72 : 1; const weightTransfer = THREE.MathUtils.clamp(this.lastAcceleration * 0.018, -0.22, 0.22); const tractionLimit = normalForce * spec.grip * surfaceGrip * (1 - weightTransfer * 0.2);
        const throttleForce = controls.throttle ? tune.mass * spec.acc : 0; const brakeForce = controls.brake ? tune.mass * tune.brake : controls.handbrake ? tune.mass * 13 : 0; const sign = Math.sign(speedBefore || 1); const rollingForce = sign * tune.mass * tune.rolling; const gravityForce = -tune.mass * GRAVITY * Math.sin(grade); const aeroForce = -sign * tune.drag * speedBefore * speedBefore; const requestedForce = throttleForce - sign * brakeForce - rollingForce + gravityForce + aeroForce; const longitudinalForce = THREE.MathUtils.clamp(requestedForce, -tractionLimit, tractionLimit);
        this.velocityVector.addScaledVector(forward, longitudinalForce / tune.mass * dt);
        if (!controls.throttle && speedBefore >= -0.01 && this.velocityVector.dot(forward) < 0) {
            this.velocityVector.addScaledVector(forward, -this.velocityVector.dot(forward));
        }
        const inputSteer = (controls.left ? 1 : 0) - (controls.right ? 1 : 0); this.steer = THREE.MathUtils.damp(this.steer, inputSteer, controls.handbrake ? 8 : 5.2, dt); const speedFactor = THREE.MathUtils.clamp(Math.abs(speedBefore) / 18, 0, 1); this.yaw += this.steer * speedFactor * dt * (speedBefore >= 0 ? 1 : -1) * Math.min(1.55, Math.abs(speedBefore) / tune.wheelBase) * 0.42;
        const lateralSpeed = this.velocityVector.dot(right); const lateralForce = THREE.MathUtils.clamp(-lateralSpeed * tune.mass * (wet ? 4.2 : 6.5) * spec.grip, -tractionLimit, tractionLimit); this.velocityVector.addScaledVector(right, lateralForce / tune.mass * dt);
        const drag = THREE.MathUtils.clamp(tune.drag * this.velocityVector.length(), 0, 0.22); this.velocityVector.multiplyScalar(1 - drag * dt); const maxSpeed = spec.max * (wet ? 0.9 : 1); if (this.velocityVector.length() > maxSpeed) this.velocityVector.setLength(maxSpeed);
        this.syncSpeed(); this.position.addScaledVector(this.velocityVector, dt); const road = this.track.getRoadDistance(this.position); this.syncSpeed(); if (road.d > 10) this.velocityVector.multiplyScalar(Math.max(0, 1 - (spec.name === "Rally X" ? 0.12 : 0.26) * dt)); else if (wet) this.velocityVector.multiplyScalar(1 - 0.018 * dt); this.collideWithRivals();
        let correctedRoad = this.track.getRoadDistance(this.position); if (this.recovery > 0.2 && Math.abs(this.velocity) < 34) { const recoveryTangent = this.track.route.getTangentAt(correctedRoad.t); this.yaw = dampAngle(this.yaw, Math.atan2(recoveryTangent.x, recoveryTangent.z), 1.8, dt); }
        correctedRoad = this.collideWithTrack(correctedRoad);
        this.syncSpeed();
        this.player.root.position.copy(this.position);
        groundVehicle(this.player.root,this.player.wheels,this.track,correctedRoad.t,this.yaw,-1);
        this.position.y=this.player.root.position.y;
        this.lastAcceleration = (this.velocity - speedBefore) / Math.max(dt, 0.001);
        this.player.updateVisual(dt, { steer: this.steer, speed: this.velocity, braking: controls.brake || controls.handbrake, acceleration: this.lastAcceleration, elapsed: this.elapsed });
        this.distance += Math.abs(this.velocity * dt); if (correctedRoad.t < this.previousT - 0.55 && Math.abs(this.velocity) > 5) this.lap++; this.previousT = correctedRoad.t; if (this.lap > 3) { this.lap = 1; this.onToast?.("¡Tres vueltas completadas! Sigue explorando."); }
        this.camera.update(dt, { position: this.position, forward: this.forward(), speed: this.velocity }); return this.snapshot(correctedRoad);
    }

    snapshot(road = this.track.getRoadDistance(this.position)) { return { heading: this.yaw, speed: Math.abs(this.velocity), gear: this.velocity < 0 ? "R" : Math.min(6, 1 + Math.floor(Math.abs(this.velocity) / 13)), distance: this.distance, clock: this.elapsed, road, position: this.position, velocity: this.velocity, steer: this.steer }; }
}
