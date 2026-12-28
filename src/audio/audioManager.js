// Per-track gain keeps the quieter original themes level with the new recordings.
const GARAGE_TRACK = { file: "menu-theme.wav", title: "Garaje", gain: 0.46 };
const RACE_TRACKS = [
    { file: "recta-solar.wav", title: "Recta solar", gain: 0.33 },
    { file: "curva-de-neon.wav", title: "Curva de neón", gain: 0.29 },
    { file: "asfalto-rojo.wav", title: "Asfalto rojo", gain: 0.24 },
    { file: "race-theme.wav", title: "Tema de carrera", gain: 0.62 },
    { file: "pulso-de-lluvia.wav", title: "Pulso de lluvia", gain: 0.35 },
    { file: "ultima-chicana.wav", title: "Última chicana", gain: 0.25 },
];

export class AudioManager {
    constructor() {
        this.levels = { master:0.72, sfx:0.82, music: 0.32, engine: 0.55, ambience: 0.16 };
        this.context = null; this.master = null; this.musicBus = null; this.engineBus = null; this.sfxBus = null; this.ambienceBus = null;
        this.buffers = {}; this.engineSource = null; this.engineOscillator = null; this.engineHarmonic = null; this.engineGain = null;
        this.musicPlayer = null;
        this.currentTrack = null;
        this.nextRaceIndex = 0;
        this.turboSource = null; this.turboGain = null; this.windSource = null; this.windGain = null; this.enabled = true; this.lastGear = null; this.lastBraking = false; this.skidCooldown = 0;
    }

    setVolume(channel, level) {
        if (!Object.hasOwn(this.levels, channel) || !Number.isFinite(level)) return;
        this.levels[channel] = Math.max(0, Math.min(1, level));
        const bus = channel === "master" ? this.master : this[channel + "Bus"];
        if (bus) bus.gain.setTargetAtTime(channel === "master" && !this.enabled ? 0 : this.levels[channel], this.context.currentTime, 0.035);
    }

    async init() {
        if (!this.context) {
            const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return false;
            this.context = new Context();
            this.master = this.context.createGain(); this.master.gain.value = this.enabled ? this.levels.master : 0;
            const compressor = this.context.createDynamicsCompressor(); compressor.threshold.value = -18; compressor.knee.value = 12; compressor.ratio.value = 4; compressor.attack.value = 0.006; compressor.release.value = 0.18;
            this.musicBus = this.context.createGain(); this.musicBus.gain.value = this.levels.music;
            this.engineBus = this.context.createGain(); this.engineBus.gain.value = this.levels.engine;
            this.sfxBus = this.context.createGain(); this.sfxBus.gain.value = this.levels.sfx;
            this.ambienceBus = this.context.createGain(); this.ambienceBus.gain.value = this.levels.ambience;
            this.musicBus.connect(this.master); this.engineBus.connect(this.master); this.sfxBus.connect(this.master); this.ambienceBus.connect(this.master); this.master.connect(compressor); compressor.connect(this.context.destination);
            this.musicPlayer = new Audio();
            const musicInput = this.context.createMediaElementSource(this.musicPlayer);
            this.trackGain = this.context.createGain();
            musicInput.connect(this.trackGain);
            this.trackGain.connect(this.musicBus);
            this.musicPlayer.onended = () => this.playNextRaceTrack();
            this.engineReady = this.loadEngineBuffer().then(() => this.buildEngineLayers());
        }
        if (this.context.state === "suspended") await this.context.resume();
        await this.engineReady;
        return true;
    }

    async loadEngineBuffer() {
        try {
            const response = await fetch("./assets/audio/engine-loop.wav");
            if (response.ok) this.buffers.engine = await this.context.decodeAudioData(await response.arrayBuffer());
        } catch { /* The synthesized engine layers also work on their own. */ }
    }

    buildEngineLayers() {
        if (!this.context) return;
        const now = this.context.currentTime;
        if (this.buffers.engine) { this.engineSource = this.context.createBufferSource(); this.engineSource.buffer = this.buffers.engine; this.engineSource.loop = true; this.engineSource.loopStart = 0.05; this.engineSource.loopEnd = Math.max(0.1, this.buffers.engine.duration - 0.08); this.engineSource.connect(this.engineBus); this.engineSource.start(now); }
        this.engineGain = this.context.createGain(); this.engineGain.gain.value = 0; this.engineGain.connect(this.engineBus);
        this.engineOscillator = this.context.createOscillator(); this.engineOscillator.type = "sawtooth"; this.engineOscillator.frequency.value = 72; this.engineOscillator.connect(this.engineGain); this.engineOscillator.start(now);
        this.engineHarmonic = this.context.createOscillator(); this.engineHarmonic.type = "triangle"; this.engineHarmonic.frequency.value = 144; const harmonicGain = this.context.createGain(); harmonicGain.gain.value = 0.24; this.engineHarmonic.connect(harmonicGain); harmonicGain.connect(this.engineGain); this.engineHarmonic.start(now);
        const noise = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate), data = noise.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.turboSource = this.context.createBufferSource(); this.turboSource.buffer = noise; this.turboSource.loop = true; const turboFilter = this.context.createBiquadFilter(); turboFilter.type = "bandpass"; turboFilter.frequency.value = 2600; turboFilter.Q.value = 0.7; this.turboGain = this.context.createGain(); this.turboGain.gain.value = 0; this.turboSource.connect(turboFilter); turboFilter.connect(this.turboGain); this.turboGain.connect(this.engineBus); this.turboSource.start(now);
        this.windSource = this.context.createBufferSource(); this.windSource.buffer = noise; this.windSource.loop = true; const windFilter = this.context.createBiquadFilter(); windFilter.type = "highpass"; windFilter.frequency.value = 900; this.windGain = this.context.createGain(); this.windGain.gain.value = 0; this.windSource.connect(windFilter); windFilter.connect(this.windGain); this.windGain.connect(this.ambienceBus); this.windSource.start(now);
    }

    playTrack(track, attemptsLeft = 1) {
        if (!this.musicPlayer) return;
        this.currentTrack = track;
        this.trackGain.gain.value = track.gain;
        this.musicPlayer.loop = track === GARAGE_TRACK;
        this.musicPlayer.src = "./assets/audio/" + track.file;
        this.musicPlayer.play().catch(error => {
            if (this.currentTrack !== track || error.name === "AbortError") return;
            this.currentTrack = null;
            if (error.name === "NotSupportedError" && attemptsLeft > 1) {
                this.playNextRaceTrack(attemptsLeft - 1);
            }
        });
    }

    playNextRaceTrack(attemptsLeft = RACE_TRACKS.length) {
        const track = RACE_TRACKS[this.nextRaceIndex];
        this.nextRaceIndex = (this.nextRaceIndex + 1) % RACE_TRACKS.length;
        this.playTrack(track, attemptsLeft);
    }

    startMenuMusic() { this.playTrack(GARAGE_TRACK); }
    startRaceMusic() { this.playNextRaceTrack(); this.playLaunch(); }
    pauseMusic() { this.musicPlayer?.pause(); }
    resumeMusic() { if (this.musicPlayer && this.currentTrack) return this.musicPlayer.play(); }
    pauseEngine() { if (!this.context) return; const now = this.context.currentTime; this.engineGain?.gain.setTargetAtTime(0, now, 0.08); this.turboGain?.gain.setTargetAtTime(0, now, 0.08); this.windGain?.gain.setTargetAtTime(0, now, 0.08); }

    setEnabled(value) { this.enabled = value; if (this.master && this.context) this.master.gain.setTargetAtTime(value ? this.levels.master : 0, this.context.currentTime, 0.04); }

    update(snapshot, controls, dt = 0.016) {
        if (!this.context || !this.enabled) return;
        const now = this.context.currentTime, speed = Math.abs(snapshot.speed || 0), factor = Math.min(speed / 76, 1), throttle = controls.throttle ? 1 : 0;
        if (this.engineSource) this.engineSource.playbackRate.setTargetAtTime(0.66 + factor * 1.35 + throttle * 0.12, now, 0.05);
        if (this.engineOscillator) this.engineOscillator.frequency.setTargetAtTime(58 + factor * 270 + throttle * 28, now, 0.04);
        if (this.engineHarmonic) this.engineHarmonic.frequency.setTargetAtTime(116 + factor * 540, now, 0.04);
        this.engineGain?.gain.setTargetAtTime(0.02 + factor * 0.18 + throttle * 0.035, now, 0.06);
        this.turboGain?.gain.setTargetAtTime(throttle * factor * 0.085, now, 0.08);
        this.windGain?.gain.setTargetAtTime(factor * factor * 0.09, now, 0.12);
        const braking = !!((controls.brake && (snapshot.velocity || 0) >= 0) || controls.handbrake);
        if (braking && !this.lastBraking && speed > 5) this.playBrake();
        if (braking && controls.handbrake && speed > 18 && Math.abs(snapshot.steer || 0) > 0.2 && this.skidCooldown <= 0) { this.playSkid(); this.skidCooldown = 0.22; }
        this.lastBraking = braking; this.skidCooldown = Math.max(0, this.skidCooldown - dt);
        if (this.lastGear !== null && snapshot.gear !== this.lastGear) this.playGearChange(snapshot.gear);
        this.lastGear = snapshot.gear;
    }

    event(type, detail = {}) { if (type === "impact") this.playImpact(detail.strong); if (type === "reset") this.playReset(); }

    tone({ frequency = 440, duration = 0.12, type = "sine", volume = 0.08, endFrequency = frequency * 0.7 }) {
        if (!this.context || !this.enabled) return;
        const now = this.context.currentTime, oscillator = this.context.createOscillator(), gain = this.context.createGain(); oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, now); oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), now + duration); gain.gain.setValueAtTime(0.001, now); gain.gain.exponentialRampToValueAtTime(volume, now + 0.012); gain.gain.exponentialRampToValueAtTime(0.001, now + duration); oscillator.connect(gain); gain.connect(this.sfxBus); oscillator.start(now); oscillator.stop(now + duration + 0.03);
    }

    playLaunch() { this.tone({ frequency: 110, endFrequency: 620, duration: 0.32, type: "sawtooth", volume: 0.08 }); setTimeout(() => this.tone({ frequency: 640, endFrequency: 180, duration: 0.16, type: "square", volume: 0.045 }), 260); }
    playGearChange(gear) { this.tone({ frequency: 220 + (Number(gear) || 1) * 20, endFrequency: 90, duration: 0.07, type: "square", volume: 0.055 }); }
    playBrake() { this.tone({ frequency: 880, endFrequency: 260, duration: 0.22, type: "sawtooth", volume: 0.045 }); }
    playSkid() { this.tone({ frequency: 1700, endFrequency: 520, duration: 0.16, type: "square", volume: 0.018 }); }
    playImpact(strong = false) { this.tone({ frequency: strong ? 92 : 150, endFrequency: 34, duration: strong ? 0.42 : 0.2, type: "sawtooth", volume: strong ? 0.18 : 0.09 }); this.tone({ frequency: 720, endFrequency: 120, duration: 0.08, type: "square", volume: strong ? 0.08 : 0.035 }); }
    playReset() { this.tone({ frequency: 260, endFrequency: 560, duration: 0.18, type: "triangle", volume: 0.06 }); }
}
