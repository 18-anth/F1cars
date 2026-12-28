import { groundVehicle, carContact } from "./contact.js";
import * as THREE from "three";
import { GRAVITY, WET_GRIP } from "./roadDynamics.js";
import { crossedFinishLine, getPlayerStartingT, TOTAL_LAPS } from "../data/raceProgress.js";

const PHYSICS_TUNES = {
    "Kukis GT": { mass: 1180, wheelBase: 2.7, drag: 0.0022, rolling: 0.018, brake: 38 },
    "Rally X": { mass: 1320, wheelBase: 2.8, drag: 0.0028, rolling: 0.022, brake: 35 },
    "Retro 68": { mass: 1080, wheelBase: 2.5, drag: 0.0032, rolling: 0.026, brake: 32 },
};
const REVERSE_ENGAGE_SPEED = 0.5;

export function getDriveForces(controls, speed, acceleration, brakeForce) {
    const reversing = controls.brake && speed <= REVERSE_ENGAGE_SPEED;
    return {
        drive: controls.brake ? (reversing ? -acceleration * 0.55 : 0) : controls.throttle ? acceleration : 0,
        braking: controls.brake && !reversing ? brakeForce : controls.handbrake ? 13 : 0,
        reversing,
    };
}

function dampAngle(current, target, lambda, dt) {
    let delta = (target - current + Math.PI) % (Math.PI * 2) - Math.PI;
    if (delta < -Math.PI) delta += Math.PI * 2;
    return current + delta * (1 - Math.exp(-lambda * dt));
}

export class VehiclePhysics {
    constructor({ track, player, rivals, input, camera, particles, difficulty, onImpact, onCrash, onAudio, onToast, onFinish }) {
        this.track = track; this.player = player; this.rivals = rivals; this.input = input; this.camera = camera; this.particles = particles; this.difficulty = difficulty; this.onImpact = onImpact; this.onCrash = onCrash; this.onAudio = onAudio; this.onToast = onToast; this.onFinish = onFinish;
        this.position = new THREE.Vector3(); this.velocityVector = new THREE.Vector3(); this.velocity = 0; this.steer = 0; this.yaw = 0; this.distance = 0; this.elapsed = 0; this.lap = 1; this.previousT = 0; this.started = false; this.impactCooldown = 0; this.recovery = 0; this.lastAcceleration = 0;
    }

    setTrack(track) { this.track = track; this.reset(); }
    reset() {
        this.player.clearDamage();
        const startT = getPlayerStartingT(this.track.length);
        const { p, tan } = this.track.trackFrame(startT);
        this.position.copy(p);
        this.velocityVector.set(0, 0, 0);
        this.velocity = this.steer = this.distance = this.elapsed = this.lastAcceleration = 0;
        this.impactCooldown = this.recovery = 0;
        this.lap = 0;
        this.previousT = startT;
        this.yaw = Math.atan2(tan.x, tan.z);
        this.player.root.position.copy(p);
        groundVehicle(this.player.root, this.player.wheels, this.track, startT, this.yaw, -1);
        this.position.y = this.player.root.position.y;
        this.player.visual.position.y = 0;
        this.player.visual.rotation.set(0, Math.PI, 0);
    }
    start() { this.reset(); this.started = true; }
    pause() { if (this.started) { this.started = false; this.paused = true; } }
    resume() { if (this.paused) { this.paused = false; this.started = true; } }
    stop() { this.started = false; this.paused = false; this.velocityVector.set(0, 0, 0); this.velocity = 0; }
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
        if (!this.started || dt <= 0) return this.snapshot();
        this.elapsed += dt; this.impactCooldown = Math.max(0, this.impactCooldown - dt); this.recovery = Math.max(0, this.recovery - dt);
        const controls = this.input.state();
        this.input.consumeLatency();
        const wet = weather === "rain", spec = this.player.spec, tune = this.tune();
        const roadBefore = this.track.getRoadDistance(this.position);
        const frame = this.track.trackFrame(roadBefore.t);
        const forward = this.forward(), right = this.right();
        const speedBefore = this.velocityVector.dot(forward);
        const lateralSpeed = this.velocityVector.dot(right);
        const grade = frame.tan.y / Math.hypot(frame.tan.x, frame.tan.z);
        const crossSlope = Math.tan(frame.bank);
        const slopeSquared = 1 + grade * grade + crossSlope * crossSlope;
        // Project gravity onto the road plane, then into the car's current axes.
        const gravityScale = -GRAVITY / slopeSquared;
        const gx = gravityScale * (grade * frame.normal.z + crossSlope * frame.normal.x);
        const gz = gravityScale * (-grade * frame.normal.x + crossSlope * frame.normal.z);
        const downhill = gx * forward.x + gz * forward.z;
        const across = gx * right.x + gz * right.z;
        const onShoulder = roadBefore.d > this.track.TRACK_WIDTH / 2;
        const shoulderGrip = onShoulder ? (spec.name === "Rally X" ? 0.90 : 0.70) : 1;
        const grip = GRAVITY * spec.grip * shoulderGrip * (wet ? WET_GRIP : 1) / Math.sqrt(slopeSquared);

        const { drive, braking, reversing } = getDriveForces(controls, speedBefore, spec.acc, tune.brake);
        const resistance = braking + GRAVITY * tune.rolling;
        const opposing = THREE.MathUtils.clamp(speedBefore / dt + drive + downhill, -resistance, resistance);
        let longitudinal = THREE.MathUtils.clamp(drive - opposing, -grip, grip);
        const sideResponse = controls.handbrake ? 2.2 : wet ? 4.2 : 6.5;
        let lateral = THREE.MathUtils.clamp(-lateralSpeed * sideResponse * spec.grip, -grip, grip);
        // At walking pace the tyres can hold the cross-slope without sliding downhill.
        lateral -= across * Math.max(0, 1 - Math.abs(speedBefore) / 3);
        const demand = Math.hypot(longitudinal, lateral);
        if (demand > grip) {
            longitudinal *= grip / demand;
            lateral *= grip / demand;
        }
        this.velocityVector.addScaledVector(forward, (longitudinal + downhill) * dt);
        this.velocityVector.addScaledVector(right, (lateral + across) * dt);

        const inputSteer = Number(controls.left) - Number(controls.right);
        this.steer = THREE.MathUtils.damp(this.steer, inputSteer, controls.handbrake ? 8 : 5.2, dt);
        const speed = Math.abs(speedBefore);
        const yawLimit = THREE.MathUtils.lerp(1.35, 0.65, THREE.MathUtils.smoothstep(speed, 9, 30));
        const yawRate = Math.min(speed * Math.tan(0.36) / tune.wheelBase, yawLimit);
        this.yaw += this.steer * Math.sign(speedBefore) * yawRate * dt;
        const drag = THREE.MathUtils.clamp(tune.drag * this.velocityVector.length(), 0, 0.22); this.velocityVector.multiplyScalar(1 - drag * dt); const maxSpeed = reversing ? 10 : spec.max * (wet ? 0.9 : 1); if (this.velocityVector.length() > maxSpeed) this.velocityVector.setLength(maxSpeed);
        this.position.addScaledVector(this.velocityVector, dt);
        if (onShoulder) this.velocityVector.multiplyScalar(1 - (spec.name === "Rally X" ? 0.12 : 0.26) * dt);
        else if (wet) this.velocityVector.multiplyScalar(1 - 0.018 * dt);
        this.syncSpeed();
        this.collideWithRivals();
        let correctedRoad = this.track.getRoadDistance(this.position); if (this.recovery > 0.2 && Math.abs(this.velocity) < 34) { const recoveryTangent = this.track.route.getTangentAt(correctedRoad.t); this.yaw = dampAngle(this.yaw, Math.atan2(recoveryTangent.x, recoveryTangent.z), 1.8, dt); }
        correctedRoad = this.collideWithTrack(correctedRoad);
        this.syncSpeed();
        this.player.root.position.copy(this.position);
        groundVehicle(this.player.root,this.player.wheels,this.track,correctedRoad.t,this.yaw,-1);
        this.position.y=this.player.root.position.y;
        this.lastAcceleration = (this.velocity - speedBefore) / Math.max(dt, 0.001);
        this.player.updateVisual(dt, { steer: this.steer, speed: this.velocity, braking: controls.handbrake || (controls.brake && !reversing), acceleration: this.lastAcceleration, elapsed: this.elapsed });
        this.distance += Math.abs(this.velocity * dt);
        const finishedRace = crossedFinishLine(this.previousT, correctedRoad.t, this.velocity);
        if (finishedRace) {
            this.lap++;
            if (this.lap <= TOTAL_LAPS) this.onToast?.(`Vuelta ${this.lap} de ${TOTAL_LAPS}.`);
        }
        this.previousT = correctedRoad.t;
        this.camera.update(dt, { position: this.position, forward: this.forward(), speed: this.velocity });
        const snapshot = this.snapshot(correctedRoad);
        if (finishedRace && this.lap > TOTAL_LAPS) this.onFinish?.(snapshot);
        return snapshot;
    }

    snapshot(road = this.track.getRoadDistance(this.position)) { return { heading: this.yaw, speed: Math.abs(this.velocity), gear: this.velocity < 0 ? "R" : Math.min(6, 1 + Math.floor(Math.abs(this.velocity) / 13)), distance: this.distance, clock: this.elapsed, road, position: this.position, velocity: this.velocity, steer: this.steer, lap: this.lap }; }
}
