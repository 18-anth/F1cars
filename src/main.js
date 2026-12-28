import * as THREE from "https://unpkg.com/three@0.160.0/build/three.module.js";
import { getTrackDefinition } from "./data/tracksCatalog.js";
import { getInitialQuality, QualityManager } from "./config/quality.js";
import { InputManager } from "./core/input.js";
import { FollowCamera } from "./core/camera.js";
import { createTrack } from "./world/track.js";
import { CAR_SPECS, createPlayerCar, createRivalCar } from "./entities/car.js";
import { VehiclePhysics } from "./physics/vehiclePhysics.js";
import { ParticlePool } from "./fx/particles.js";
import { CrashSequence } from "./fx/crashSequence.js";
import { Hud } from "./ui/hud.js";
import { AudioManager } from "./audio/audioManager.js";

const $ = (id) => document.getElementById(id);
const initialQuality = getInitialQuality();
let savedTrack = "urban-sprint";
try { savedTrack = localStorage.getItem("f1Track") || savedTrack; } catch { /* private browsing */ }
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8c7d5);
scene.fog = new THREE.Fog(0xa8c7d5, 260, 1000);
const camera = new THREE.PerspectiveCamera(67, innerWidth / innerHeight, 0.1, 1200);
const renderer = new THREE.WebGLRenderer({ antialias: initialQuality.level !== "low", powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, { low: 0.82, medium: 1.08, high: 1.5 }[initialQuality.level])); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = initialQuality.level !== "low"; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.outputColorSpace = THREE.SRGBColorSpace; $("game").appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xd9e9f4, 0x394535, 1.55); const sun = new THREE.DirectionalLight(0xffe4b5, 3); sun.position.set(-100, 150, 70); sun.castShadow = initialQuality.level !== "low"; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -290; sun.shadow.camera.right = 290; sun.shadow.camera.top = 230; sun.shadow.camera.bottom = -230; sun.shadow.bias = -0.00025; sun.shadow.radius = 4; scene.add(hemi, sun);
const environmentFaces = Array.from({ length: 6 }, (_, face) => { const canvas = document.createElement("canvas"); canvas.width = canvas.height = 96; const context = canvas.getContext("2d"); const gradient = context.createLinearGradient(0, 0, 0, 96); gradient.addColorStop(0, face === 2 ? "#b6d0e1" : "#718c9c"); gradient.addColorStop(0.52, "#d4c6a9"); gradient.addColorStop(1, face === 3 ? "#364138" : "#39453d"); context.fillStyle = gradient; context.fillRect(0, 0, 96, 96); return canvas; });
const environment = new THREE.CubeTexture(environmentFaces); environment.colorSpace = THREE.SRGBColorSpace; environment.needsUpdate = true; scene.environment = environment; scene.environmentIntensity = 0.65;
const skyCanvas = document.createElement("canvas"); skyCanvas.width = 1024; skyCanvas.height = 512; const skyContext = skyCanvas.getContext("2d"); const skyGradient = skyContext.createLinearGradient(0, 0, 0, 512); skyGradient.addColorStop(0, "#76a9c8"); skyGradient.addColorStop(0.55, "#b7cbd0"); skyGradient.addColorStop(0.82, "#e1d8c3"); skyGradient.addColorStop(1, "#eef0e8"); skyContext.fillStyle = skyGradient; skyContext.fillRect(0, 0, 1024, 512);
const skyTexture = new THREE.CanvasTexture(skyCanvas); skyTexture.colorSpace = THREE.SRGBColorSpace; const skyMaterial = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, depthWrite: false, fog: false }); const skyDome = new THREE.Mesh(new THREE.SphereGeometry(950, 32, 18), skyMaterial); skyDome.renderOrder = -1; scene.add(skyDome);

const vehicleLayer = new THREE.Group(); scene.add(vehicleLayer); let track = createTrack({ THREE, renderer, scene, definition: getTrackDefinition(savedTrack) });
const player = createPlayerCar({ THREE, world: vehicleLayer, quality: initialQuality.level });
const rivalColors = [0xe63d37, 0xffc928, 0x9c70e8, 0xeeeeee]; const rivals = rivalColors.map((color, i) => ({ mesh: createRivalCar({ THREE, world: vehicleLayer, color, quality: initialQuality.level }), t: 0.18 + i * 0.17, speed: 0.035 + i * 0.004, offset: i % 2 ? 3.2 : -3.2 }));
const particles = new ParticlePool({ scene, quality: initialQuality.level }); const followCamera = new FollowCamera(camera); followCamera.setVehicleVisual(player.visual, player.cockpit); const hud = new Hud(); const crashSequence = new CrashSequence({ camera: followCamera, particles, hud });
let weather = "sun", timeMode = "day", clockHour = 12, dayCycle = false, started = false, soundOn = true; let currentSnapshot = { speed: 0, gear: 1, distance: 0, clock: 0, position: new THREE.Vector3(), steer: 0 };
const audio = new AudioManager();
let audioGain = null;

async function initAudio() { try { await audio.init(); audio.setEnabled(soundOn); } catch { /* audio optional */ } }
function updateAudio(dt = 0.016) { audio.setEnabled(soundOn); audio.update(currentSnapshot, input.state(), dt); }
function updateLighting() { const night = timeMode === "night" || (dayCycle && (clockHour < 6 || clockHour > 19)); const sunset = timeMode === "sunset" || (dayCycle && clockHour > 17 && clockHour < 20); sun.intensity = night ? 0.18 : sunset ? 1.65 : 3; hemi.intensity = night ? 0.28 : sunset ? 0.85 : 1.65; sun.color.set(night ? 0x8da9ff : sunset ? 0xff9a61 : 0xffe4b5); scene.background.set(night ? 0x07142d : sunset ? 0xd98767 : track.definition.palette.sky); skyMaterial.color.set(night ? 0x25334e : sunset ? 0xffa16a : 0xffffff); scene.fog = scene.fog || new THREE.Fog(track.definition.palette.fog, 260, 1000); scene.fog.color.copy(scene.background); scene.fog.near = 260; scene.fog.far = 1000; renderer.toneMappingExposure = night ? 0.8 : sunset ? 1.05 : 1.12; sun.position.set(night ? -35 : -100, night ? 55 : 150, 70); sun.castShadow = quality.preset.shadows && !night; }
function setTime(mode) { timeMode = mode; clockHour = mode === "night" ? 0 : mode === "sunset" ? 18 : 12; updateLighting(); }
function setWeather(next) { weather = next; quality.setWeather(weather); track.roadMat.roughness = weather === "rain" ? 0.24 : 0.72; track.roadMat.clearcoat = weather === "rain" ? 0.7 : 0.35; track.roadMat.clearcoatRoughness = weather === "rain" ? 0.08 : 0.3; track.roadMat.color.set(weather === "rain" ? 0x879297 : 0xffffff); hud.showToast(weather === "rain" ? "Lluvia activada: cuidado con el agarre." : "Clima soleado activado."); }

let physics;
function startRace() { initAudio(); if (audioContext?.state === "suspended") audioContext.resume(); hud.showRaceOver(false); hud.showMenu(false); physics.start(); started = true; setWeather($("weather").value); setTime($("timeMode").value); hud.showToast("¡A correr! Busca tu línea y compite por el circuito."); }
function handleAction(action) { if (action === "reset") { physics.reset(); hud.showToast("Vehículo recolocado."); } if (action === "camera") { followCamera.toggle(); const cameraLabel = ["CHASE", "CERCANA", "COCKPIT"][followCamera.mode]; hud.setText("cameraBtn", `CAM: ${cameraLabel}`); hud.showToast(`Cámara: ${cameraLabel.toLowerCase()}.`); } if (action === "cycle") { dayCycle = !dayCycle; hud.showToast(dayCycle ? "Ciclo día/noche activado" : "Ciclo día/noche pausado"); } if (action === "garage") openGarage(); }
function openGarage() { started = false; physics.stop(); audio.pauseEngine(); audio.startMenuMusic(); hud.showRaceOver(false); hud.showMenu(true); }
async function startRace() { await initAudio(); audio.startRaceMusic(); hud.showRaceOver(false); hud.showMenu(false); physics.start(); started = true; setWeather($("weather").value); setTime($("timeMode").value); hud.showToast("¡A correr! Busca tu línea y compite por el circuito."); }
function handleAction(action) { if (action === "reset") { physics.reset(); audio.event("reset"); hud.showToast("Vehículo recolocado."); } if (action === "camera") { followCamera.toggle(); const cameraLabel = ["CHASE", "CERCANA", "COCKPIT"][followCamera.mode]; hud.setText("cameraBtn", `CAM: ${cameraLabel}`); hud.showToast(`Cámara: ${cameraLabel.toLowerCase()}.`); } if (action === "cycle") { dayCycle = !dayCycle; hud.showToast(dayCycle ? "Ciclo día/noche activado" : "Ciclo día/noche pausado"); } if (action === "garage") openGarage(); }
const input = new InputManager({ onAction: handleAction });

function updateRivals(dt) { const difficulty = $("difficulty").value; const multiplier = difficulty === "hard" ? 1.35 : difficulty === "easy" ? 0.75 : 1; for (const rival of rivals) { rival.t = (rival.t + rival.speed * dt * multiplier) % 1; const { p, tan } = track.moveAlong(rival.t, rival.offset); rival.mesh.position.copy(p); rival.mesh.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI; for (const wheel of rival.mesh.userData.wheels || []) wheel.rotation.x -= rival.speed * dt * 18; } }
function updateRain(dt) { if (weather !== "rain" || !track.rain.visible) return; const attribute = track.rain.geometry.attributes.position, count = track.rain.activeCount; for (let i = 0; i < count; i++) { attribute.array[i * 3] += currentSnapshot.position.x * 0.0005; attribute.array[i * 3 + 1] -= 38 * dt; if (attribute.array[i * 3 + 1] < 0) { attribute.array[i * 3 + 1] = 40 + Math.random() * 8; attribute.array[i * 3] = currentSnapshot.position.x + (Math.random() - 0.5) * 90; attribute.array[i * 3 + 2] = currentSnapshot.position.z + (Math.random() - 0.5) * 90; } } attribute.needsUpdate = true; track.rain.position.set(currentSnapshot.position.x, 0, currentSnapshot.position.z); }

function switchTrack(trackId) {
    const definition = getTrackDefinition(trackId); if (definition.id === track.id) return;
    started = false; physics.stop(); const previous = track; track = createTrack({ THREE, renderer, scene, definition }); previous.dispose(); followCamera.setCollisionRoot(track.world); physics.setTrack(track); quality.setTrack(track); hud.setValue("trackSelect", track.id); hud.setTrackInfo(definition.name, definition.description); hud.showMenu(true); setWeather($("weather").value); updateLighting(); try { localStorage.setItem("f1Track", track.id); } catch { /* private browsing */ } hud.showToast(`Pista cargada: ${definition.name}.`);
}

physics = new VehiclePhysics({ track, player, rivals, input, camera: followCamera, particles, difficulty: () => $("difficulty").value, onImpact: (strength, normal) => followCamera.triggerShake(strength, normal), onCrash: (event) => crashSequence.trigger(event), onAudio: (event) => audio.event(event.type, event), onToast: (text) => hud.showToast(text) }); physics.reset();
const quality = new QualityManager({ renderer, sun, world: track.world, rain: track.rain, puddles: track.puddles, getWeather: () => weather, onLevelChange: (level, mode, preset) => { player.setQuality(level); particles.setQuality(level); hud.setText("qualityLabel", mode === "auto" ? `AUTO · ${preset.label}` : preset.label); } });
hud.setValue("quality", quality.mode); hud.setValue("trackSelect", track.id); hud.setTrackInfo(track.definition.name, track.definition.description); followCamera.setCollisionRoot(track.world); quality.applyLevel(quality.level);

hud.bindQuality((mode) => { quality.setMode(mode); hud.showToast(mode === "auto" ? "Calidad automática: se adapta al rendimiento." : `Calidad gráfica: ${quality.preset.label}.`); }); hud.bindTrack(switchTrack);
hud.bind("cameraBtn", "click", () => handleAction("camera"));
hud.bind("carSelect", "change", (event) => { player.setType(event.target.value); hud.setGarageInfo(CAR_SPECS[event.target.value].desc); }); const carKeys = Object.keys(CAR_SPECS); hud.bind("prevCar", "click", () => { const index = (carKeys.indexOf($("carSelect").value) + carKeys.length - 1) % carKeys.length; $("carSelect").value = carKeys[index]; $("carSelect").dispatchEvent(new Event("change")); }); hud.bind("nextCar", "click", () => { const index = (carKeys.indexOf($("carSelect").value) + 1) % carKeys.length; $("carSelect").value = carKeys[index]; $("carSelect").dispatchEvent(new Event("change")); }); hud.bind("weather", "change", (event) => setWeather(event.target.value)); hud.bind("timeMode", "change", (event) => { dayCycle = false; setTime(event.target.value); }); hud.bind("soundBtn", "click", () => { soundOn = !soundOn; hud.setText("soundBtn", soundOn ? "🔊 Sonido: activado" : "🔇 Sonido: apagado"); if (!soundOn && audioGain) audioGain.gain.value = 0; }); hud.bind("start", "click", startRace); hud.bind("retry", "click", startRace); hud.bind("backToGarage", "click", openGarage);

document.addEventListener("pointerdown", (event) => { if (started || event.target.closest("#start")) return; initAudio().then(() => { if (!started) audio.startMenuMusic(); }); }, { once: true });

let last = performance.now(), frameIndex = 0, perfTime = 0, perfFrames = 0, fps = 0, frameTime = 0;
function animate(now) { requestAnimationFrame(animate); const realDt = Math.min((now - last) / 1000, 0.04); last = now; frameIndex++; const timeScale = crashSequence.update(realDt), dt = realDt * timeScale; if (started) { updateRivals(dt); currentSnapshot = physics.update(dt, weather); if (dayCycle) { clockHour = (clockHour + dt * 0.03) % 24; timeMode = clockHour < 6 || clockHour > 19 ? "night" : clockHour > 17 ? "sunset" : "day"; updateLighting(); } updateRain(dt); updateAudio(); } particles.update(realDt); if (frameIndex % quality.preset.mapEvery === 0) hud.drawMap($("minimap"), track, currentSnapshot, rivals); renderer.render(scene, camera); perfTime += realDt; perfFrames++; if (perfTime >= 0.5) { fps = perfFrames / perfTime; frameTime = 1000 / fps; perfTime = 0; perfFrames = 0; } const change = quality.update(realDt, started); if (change) hud.showToast(change === "down" ? `Rendimiento bajo: detalles ${quality.preset.label.toLowerCase()}.` : `Rendimiento estable: detalles ${quality.preset.label.toLowerCase()}.`); hud.update(currentSnapshot, { fps, frameTime, inputLatency: input.lastLatency, qualityLabel: quality.mode === "auto" ? `AUTO · ${quality.preset.label}` : quality.preset.label }); }
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
setWeather("sun"); setTime("day"); hud.drawMap($("minimap"), track, currentSnapshot, rivals); requestAnimationFrame(animate);
