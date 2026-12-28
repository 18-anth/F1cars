import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";

function dampAngle(current, target, lambda, dt) {
    let delta = (target - current + Math.PI) % (Math.PI * 2) - Math.PI;
    if (delta < -Math.PI) delta += Math.PI * 2;
    return current + delta * (1 - Math.exp(-lambda * dt));
}

export class FollowCamera {
    constructor(camera) {
        this.camera = camera; this.mode = 0; this.shakeTime = 0; this.shakeStrength = 0; this.shakeDirection = new THREE.Vector3(1, 0, 0);
        this.baseFov = 68; this.fovPunch = 0; this.impactTime = 0; this.impactPoint = new THREE.Vector3(); this.smoothedForward = new THREE.Vector3(0, 0, 1); this.raycaster = new THREE.Raycaster(); this.collisionRoot = null; this.vehicleVisual = null; this.cockpit = null; this.tmpDirection = new THREE.Vector3(); this.tmpTarget = new THREE.Vector3(); this.tmpDesired = new THREE.Vector3(); this.tmpRight = new THREE.Vector3();
    }

    setVehicleVisual(visual, cockpit = null) { this.vehicleVisual = visual; this.cockpit = cockpit; this.applyVisibility(); }
    applyVisibility() { if (this.vehicleVisual) this.vehicleVisual.visible = this.mode !== 2; if (this.cockpit) this.cockpit.visible = false; document.body.classList.toggle("cockpit-view", this.mode === 2); }
    toggle() { this.mode = (this.mode + 1) % 3; this.applyVisibility(); return this.mode; }
    label() { return ["persecución", "cercana", "cockpit"][this.mode]; }
    setCollisionRoot(root) { this.collisionRoot = root; }

    triggerShake(strength = 0.16, direction = null) {
        this.shakeTime = Math.max(this.shakeTime, 0.18); this.shakeStrength = Math.max(this.shakeStrength, strength);
        if (direction) this.shakeDirection.copy(direction).normalize();
    }

    triggerImpact(contact, normal, strong = false) {
        this.impactPoint.copy(contact); this.impactTime = strong ? 0.42 : 0.2; this.fovPunch = Math.max(this.fovPunch, strong ? 7 : 2.5); this.triggerShake(strong ? 0.42 : 0.11, normal);
    }

    resolveClearance(desired, target) {
        desired.y = Math.max(desired.y, 1.05);
        if (!this.collisionRoot) return desired;
        this.tmpDirection.copy(desired).sub(target); const distance = this.tmpDirection.length();
        if (distance < 0.01) return desired;
        this.tmpDirection.normalize(); this.raycaster.set(target, this.tmpDirection); this.raycaster.near = 0.55; this.raycaster.far = distance;
        const hits = this.raycaster.intersectObjects(this.collisionRoot.children, true).filter((hit) => !hit.object.userData.cameraIgnore);
        if (hits.length) desired.copy(target).addScaledVector(this.tmpDirection, Math.max(1.8, hits[0].distance - 0.7));
        return desired;
    }

    update(dt, { position, forward, speed }) {
        const speedFactor = THREE.MathUtils.clamp(Math.abs(speed) / 76, 0, 1);
        this.smoothedForward.lerp(forward, 1 - Math.exp(-9 * dt)).normalize(); this.tmpRight.set(this.smoothedForward.z, 0, -this.smoothedForward.x).normalize();
        const heading = Math.atan2(this.smoothedForward.x, this.smoothedForward.z);
        this.camera.rotation.y = dampAngle(this.camera.rotation.y, heading, 8, dt);
        const targetFov = (this.mode === 2 ? 82 : this.baseFov) + speedFactor * 4 + this.fovPunch;
        this.fovPunch = THREE.MathUtils.damp(this.fovPunch, 0, 9, dt); this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt); this.camera.updateProjectionMatrix();
        const cockpit = this.mode === 2, back = this.mode === 0 ? 9.1 : 5.4, height = this.mode === 0 ? 3.8 : 2.8;
        if (cockpit && this.cockpit) {
            const chassis = this.cockpit.parent;
            this.camera.position.copy(chassis.localToWorld(this.tmpDesired.set(0.32,1.27,-0.16)));
            this.camera.up.set(0,1,0).applyQuaternion(chassis.quaternion);
            this.camera.lookAt(chassis.localToWorld(this.tmpTarget.set(0.32,1.1,22)));
            this.impactTime = Math.max(0,this.impactTime-dt);
            this.shakeTime = Math.max(0,this.shakeTime-dt);
            return;
        }
        this.camera.up.set(0,1,0);
        const target = this.tmpTarget.set(position.x, position.y + (cockpit ? 1.28 : 1.05), position.z);
        const desired = cockpit
            ? this.tmpDesired.set(position.x + this.smoothedForward.x * 0.48 - this.tmpRight.x * 0.18, position.y + 1.25, position.z + this.smoothedForward.z * 0.48 - this.tmpRight.z * 0.18)
            : this.tmpDesired.set(position.x - this.smoothedForward.x * back, position.y + height, position.z - this.smoothedForward.z * back);
        if (this.impactTime > 0) {
            this.impactTime = Math.max(0, this.impactTime - dt);
            const weight = Math.min(1, this.impactTime * 5);
            desired.addScaledVector(this.shakeDirection, 2.2 * weight);
            target.lerp(this.impactPoint, 0.32 * weight);
        }
        if (!cockpit) this.resolveClearance(desired, target); this.camera.position.lerp(desired, 1 - Math.exp(-(this.mode === 0 ? 5.5 : 8) * dt));
        if (this.shakeTime > 0) { this.shakeTime = Math.max(0, this.shakeTime - dt); const amount = this.shakeStrength * (this.shakeTime / 0.18); this.camera.position.addScaledVector(this.shakeDirection, Math.sin(this.shakeTime * 80) * amount); this.camera.position.y += Math.cos(this.shakeTime * 63) * amount * 0.65; }
        const lookDistance = cockpit ? 22 : this.mode === 0 ? 10.5 : 15; this.camera.lookAt(position.x + this.smoothedForward.x * lookDistance, position.y + (cockpit ? 1.28 : 1.15), position.z + this.smoothedForward.z * lookDistance);
    }
}
