import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";

export class ParticlePool {
    constructor({ scene, quality = "high" }) {
        this.scene = scene; this.capacity = 96; this.items = []; this.tmp = new THREE.Vector3();
        this.sparkGeometry = new THREE.TetrahedronGeometry(0.055, 0); this.smokeGeometry = new THREE.SphereGeometry(0.16, 6, 4); this.fragmentGeometry = new THREE.BoxGeometry(0.12, 0.12, 0.28);
        this.sparkMaterial = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95 }); this.smokeMaterial = new THREE.MeshBasicMaterial({ color: 0x9caab0, transparent: true, opacity: 0.26, depthWrite: false }); this.fragmentMaterial = new THREE.MeshBasicMaterial({ color: 0xc4d0d2, transparent: true, opacity: 0.9 });
        for (let i = 0; i < this.capacity; i++) { const kind = i < 48 ? "spark" : i < 72 ? "smoke" : "fragment", mesh = new THREE.Mesh(kind === "spark" ? this.sparkGeometry : kind === "smoke" ? this.smokeGeometry : this.fragmentGeometry, kind === "spark" ? this.sparkMaterial : kind === "smoke" ? this.smokeMaterial : this.fragmentMaterial); mesh.visible = false; scene.add(mesh); this.items.push({ mesh, kind, life: 0, maxLife: 0, velocity: new THREE.Vector3(), baseScale: kind === "spark" ? 1 : kind === "smoke" ? 0.7 : 0.8 }); }
        this.setQuality(quality);
    }

    setQuality(level) { this.maxActive = level === "low" ? 12 : level === "medium" ? 34 : 58; this.fragmentBudget = level === "high" ? 8 : level === "medium" ? 3 : 0; }
    acquire(kind) { return this.items.find((item) => !item.mesh.visible && item.kind === kind) || this.items.find((item) => !item.mesh.visible); }

    emitImpact(position, normal, speed, strong = false) {
        const sparkCount = Math.min(this.maxActive, strong ? 12 + Math.floor(speed * 0.22) : 3 + Math.floor(speed * 0.08));
        for (let i = 0; i < sparkCount; i++) { const item = this.acquire("spark"); if (!item) break; item.mesh.visible = true; item.mesh.position.copy(position); item.mesh.scale.setScalar(0.7 + (i % 4) * 0.22); item.life = item.maxLife = strong ? 0.24 + (i % 5) * 0.045 : 0.16 + (i % 3) * 0.035; item.velocity.copy(normal).multiplyScalar(4 + (i % 6) * 1.8); item.velocity.x += ((i % 3) - 1) * 2.5; item.velocity.y += 2 + (i % 4) * 1.3; item.velocity.z += ((i % 4) - 1.5) * 2.2; }
        const smoke = this.acquire("smoke"); if (smoke) { smoke.mesh.visible = true; smoke.mesh.position.copy(position); smoke.mesh.scale.setScalar(strong ? 0.85 : 0.6); smoke.life = smoke.maxLife = strong ? 0.68 : 0.5; smoke.velocity.set(0, 1.1, 0); }
        if (strong && this.fragmentBudget > 0) for (let i = 0; i < this.fragmentBudget; i++) { const fragment = this.acquire("fragment"); if (!fragment) break; fragment.mesh.visible = true; fragment.mesh.position.copy(position); fragment.mesh.scale.setScalar(0.8 + (i % 3) * 0.2); fragment.life = fragment.maxLife = 0.26 + (i % 4) * 0.05; fragment.velocity.copy(normal).multiplyScalar(3 + (i % 5) * 1.4); fragment.velocity.x += ((i % 2) ? 1 : -1) * (2 + i * 0.3); fragment.velocity.y += 2.5 + (i % 3); fragment.velocity.z += ((i % 3) - 1) * 2; }
    }

    update(dt) {
        for (const item of this.items) { if (!item.mesh.visible) continue; item.life -= dt; if (item.life <= 0) { item.mesh.visible = false; continue; } item.velocity.y -= item.kind === "spark" || item.kind === "fragment" ? 18 * dt : 0.25 * dt; item.mesh.position.addScaledVector(item.velocity, dt); const t = item.life / item.maxLife; item.mesh.scale.setScalar(item.baseScale * (item.kind === "smoke" ? 1.4 - t * 0.5 : t)); item.mesh.rotation.x += dt * 12; item.mesh.rotation.y += dt * 9; item.mesh.material.opacity = item.kind === "spark" ? Math.min(1, t * 1.8) : item.kind === "fragment" ? t : t * 0.26; }
    }
}
