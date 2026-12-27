export class CrashSequence {
    constructor({ camera, particles, hud }) { this.camera = camera; this.particles = particles; this.hud = hud; this.timer = 0; this.timeScale = 1; }

    trigger({ position, normal, speed, strong }) {
        this.timer = strong ? 0.16 : 0.045;
        this.timeScale = strong ? 0.18 : 0.72;
        this.particles.emitImpact(position, normal, speed, strong);
        this.camera.triggerImpact(position, normal, strong);
        this.hud.showImpactFlash(strong);
    }

    update(realDt) {
        if (this.timer <= 0) { this.timeScale = 1; return 1; }
        this.timer = Math.max(0, this.timer - realDt);
        if (this.timer <= 0) this.timeScale = 1;
        return this.timeScale;
    }
}
