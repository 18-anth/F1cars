export const QUALITY_PRESETS = {
    low: { label: "BAJA", pixelRatio: 0.82, shadows: false, shadowSize: 512, rain: 420, particles: 6, puddles: false, decorative: false, mapEvery: 3 },
    medium: { label: "MEDIA", pixelRatio: 1.08, shadows: true, shadowSize: 1024, rain: 900, particles: 12, puddles: true, decorative: true, mapEvery: 2 },
    high: { label: "ALTA", pixelRatio: 1.5, shadows: true, shadowSize: 1536, rain: 1800, particles: 20, puddles: true, decorative: true, mapEvery: 1 },
};

export const QUALITY_ORDER = ["low", "medium", "high"];

export function getSavedQualityMode() {
    let mode = "auto";
    try { mode = localStorage.getItem("f1Quality") || "auto"; } catch { /* private browsing */ }
    return (QUALITY_PRESETS[mode] || mode === "auto") ? mode : "auto";
}

export function detectAutoQuality() {
    const cores = navigator.hardwareConcurrency || 4;
    const memory = navigator.deviceMemory || 4;
    return cores <= 4 || memory <= 4 ? "low" : cores <= 8 ? "medium" : "high";
}

export function getInitialQuality() {
    const mode = getSavedQualityMode();
    return { mode, level: mode === "auto" ? detectAutoQuality() : mode };
}

export class QualityManager {
    constructor({ renderer, sun, world, rain, puddles, getWeather, onLevelChange }) {
        const initial = getInitialQuality();
        this.mode = initial.mode;
        this.level = initial.level;
        this.renderer = renderer;
        this.sun = sun;
        this.world = world;
        this.rain = rain;
        this.puddles = puddles;
        this.getWeather = getWeather;
        this.onLevelChange = onLevelChange;
        this.windowTime = 0;
        this.windowFrames = 0;
        this.lowWindows = 0;
        this.highWindows = 0;
    }

    get preset() { return QUALITY_PRESETS[this.level]; }

    setWorld(world) { this.world = world; this.applyLevel(this.level); }
    setTrack({ world, rain, puddles }) { this.world = world; this.rain = rain; this.puddles = puddles; this.applyLevel(this.level); }

    applyLevel(level) {
        const levelChanged = level !== this.level;
        this.level = level;
        const preset = this.preset;
        document.body.dataset.quality = level;
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, preset.pixelRatio));
        this.renderer.shadowMap.enabled = preset.shadows;
        this.renderer.shadowMap.type = level === "high" ? 2 : 1;
        this.sun.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
        this.sun.castShadow = preset.shadows;
        this.rain.activeCount = preset.rain;
        this.rain.geometry.setDrawRange(0, preset.rain);
        this.rain.visible = this.getWeather() === "rain";
        this.puddles.visible = this.getWeather() === "rain" && preset.puddles;
        this.world.traverse((object) => {
            if (object.userData.decorative) object.visible = preset.decorative;
        });
        this.onLevelChange?.(level, this.mode, preset, levelChanged);
    }

    setMode(mode, announce = true) {
        this.mode = QUALITY_PRESETS[mode] ? mode : "auto";
        try { localStorage.setItem("f1Quality", this.mode); } catch { /* private browsing */ }
        this.lowWindows = 0;
        this.highWindows = 0;
        this.applyLevel(this.mode === "auto" ? detectAutoQuality() : this.mode);
        return announce;
    }

    setWeather(weather) {
        this.rain.visible = weather === "rain";
        this.puddles.visible = weather === "rain" && this.preset.puddles;
    }

    update(dt, started) {
        if (this.mode !== "auto" || !started) return null;
        this.windowTime += dt;
        this.windowFrames++;
        if (this.windowTime < 1.25) return null;
        const fps = this.windowFrames / this.windowTime;
        this.windowTime = 0;
        this.windowFrames = 0;
        if (fps < 46) { this.lowWindows++; this.highWindows = 0; }
        else if (fps > 57) { this.highWindows++; this.lowWindows = 0; }
        else { this.lowWindows = 0; this.highWindows = 0; }
        const index = QUALITY_ORDER.indexOf(this.level);
        if (this.lowWindows >= 2 && index > 0) {
            this.applyLevel(QUALITY_ORDER[index - 1]);
            this.lowWindows = 0;
            return "down";
        }
        if (this.highWindows >= 5 && index < QUALITY_ORDER.length - 1) {
            this.applyLevel(QUALITY_ORDER[index + 1]);
            this.highWindows = 0;
            return "up";
        }
        return null;
    }
}
