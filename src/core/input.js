export class InputManager {
    constructor({ onAction } = {}) {
        this.keys = Object.create(null);
        this.pendingInputAt = 0;
        this.lastLatency = 0;
        this.onAction = onAction;
        this.bindKeyboard();
        this.bindTouch();
        addEventListener("blur", () => this.clear());
    }

    bindKeyboard() {
        addEventListener("keydown", (event) => {
            this.keys[event.code] = true;
            this.pendingInputAt = performance.now();
            if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
            if (!event.repeat) {
                const key = String(event.key || "").toLowerCase();
                if (event.code === "KeyR" || key === "r") this.onAction?.("reset");
                if (event.code === "KeyC" || key === "c") this.onAction?.("camera");
                if (event.code === "KeyN" || key === "n") this.onAction?.("cycle");
                if (event.code === "Space") this.onAction?.("pause");
                if (event.code === "KeyP" || key === "p") this.onAction?.("pause");
                if (event.code === "Escape" || key === "escape") this.onAction?.("garage");
            }
        }, { passive: false });
        addEventListener("keyup", (event) => { this.keys[event.code] = false; });
    }

    bindTouch() {
        document.querySelectorAll(".ctrl").forEach((button) => {
            const key = button.dataset.key;
            const on = (event) => { event.preventDefault(); this.keys[key] = true; this.pendingInputAt = performance.now(); };
            const off = (event) => { event.preventDefault(); this.keys[key] = false; };
            button.addEventListener("pointerdown", on, { passive: false });
            ["pointerup", "pointerleave", "pointercancel"].forEach((name) => button.addEventListener(name, off, { passive: false }));
        });
    }

    clear() { Object.keys(this.keys).forEach((key) => { this.keys[key] = false; }); }

    state() {
        return {
            throttle: !!(this.keys.ArrowUp || this.keys.KeyW),
            brake: !!(this.keys.ArrowDown || this.keys.KeyS),
            left: !!(this.keys.ArrowLeft || this.keys.KeyA),
            right: !!(this.keys.ArrowRight || this.keys.KeyD),
            handbrake: !!(this.keys.ShiftLeft || this.keys.ShiftRight),
        };
    }

    consumeLatency() {
        if (!this.pendingInputAt) return this.lastLatency;
        this.lastLatency = Math.min(999, performance.now() - this.pendingInputAt);
        this.pendingInputAt = 0;
        return this.lastLatency;
    }
}
