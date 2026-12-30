import { groundVehicle } from "./physics/contact.js";
import * as THREE from "three";
import { TRACKS, getTrackDefinition } from "./data/tracksCatalog.js";
import { getInitialQuality, QualityManager } from "./config/quality.js";
import { InputManager } from "./core/input.js";
import { FollowCamera } from "./core/camera.js";
import { getNextVehicleId, getVehicleDefinition } from "./data/vehicleCatalog.js";
import { createTrack } from "./world/track.js";
import { installRoadLighting, brakeGlow, disposeSharedCarResources } from "./entities/car.js";
import { createPlayerVehicle, createRivalVehicle } from "./entities/vehicleFactory.js";
import { VehicleAssetCache } from "./entities/vehicleAssetCache.js";
import { createVehicleModelRequestController } from "./entities/vehicleModelRequestController.js";
import { VehiclePhysics } from "./physics/vehiclePhysics.js";
import { ParticlePool } from "./fx/particles.js";
import { CrashSequence } from "./fx/crashSequence.js";
import { Hud } from "./ui/hud.js";
import { AudioManager } from "./audio/audioManager.js";
import { ResourceScope } from "./core/resourceScope.js";
import { allRivalsFinished, getRaceGapText, getRaceStandings, getStartingGridSlot, getPlayerStartingT, TOTAL_LAPS } from "./data/raceProgress.js";

const $ = (id) => document.getElementById(id);
const applicationResources = new ResourceScope();
const assetBaseUrl = new URL(import.meta.env.BASE_URL, document.baseURI);
const fallbackVehicleModelPath = "models/ferrari.glb";
const dracoDecoderPath = new URL("draco/", assetBaseUrl).href;
const vehicleAssetCache = new VehicleAssetCache({
    decoderPath: dracoDecoderPath,
    diagnostics: import.meta.env?.DEV === true,
});
async function acquireVehicleAsset(definition) {
    const modelPath = definition.modelPath || fallbackVehicleModelPath;
    const modelUrl = new URL(modelPath, assetBaseUrl).href;
    try {
        const handle = await vehicleAssetCache.acquire(modelPath, modelUrl);
        return { handle, modelConfig: definition.modelPath ? definition.modelConfig : null };
    } catch (error) {
        if (definition.modelPath && modelPath !== fallbackVehicleModelPath) {
            console.warn(`Failed to load ${definition.name}; using the Ferrari fallback.`, error);
            const handle = await vehicleAssetCache.acquire(
                fallbackVehicleModelPath,
                new URL(fallbackVehicleModelPath, assetBaseUrl).href,
            );
            return { handle, modelConfig: null };
        }
        throw error;
    }
}
async function acquireVehicleModelRequest(definition) {
    const { handle, modelConfig } = await acquireVehicleAsset(definition);
    return {
        asset: handle.asset,
        modelConfig,
        release: () => handle.release(),
    };
}
const rivalVehicleIds = ["supra", "gtr", "corolla", "supra"];
const initialVehicleIds = [...new Set(["sport", ...rivalVehicleIds])];
const vehiclePreloads = new Map();
for (const id of initialVehicleIds) {
    const definition = getVehicleDefinition(id);
    const modelPath = definition.modelPath || fallbackVehicleModelPath;
    if (vehiclePreloads.has(modelPath)) continue;
    const modelUrl = new URL(modelPath, assetBaseUrl).href;
    vehiclePreloads.set(modelPath, vehicleAssetCache.preload(modelPath, modelUrl));
}
for (const circuit of TRACKS) {
    $("trackSelect").add(new Option(`${circuit.name} · ${circuit.label}`, circuit.id));
}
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
applicationResources.trackTexture(environment);
const skyCanvas = document.createElement("canvas"); skyCanvas.width = 1024; skyCanvas.height = 512; const skyContext = skyCanvas.getContext("2d"); const skyGradient = skyContext.createLinearGradient(0, 0, 0, 512); skyGradient.addColorStop(0, "#76a9c8"); skyGradient.addColorStop(0.55, "#b7cbd0"); skyGradient.addColorStop(0.82, "#e1d8c3"); skyGradient.addColorStop(1, "#eef0e8"); skyContext.fillStyle = skyGradient; skyContext.fillRect(0, 0, 1024, 512);
const skyTexture = new THREE.CanvasTexture(skyCanvas); skyTexture.colorSpace = THREE.SRGBColorSpace; const skyMaterial = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, depthWrite: false, fog: false }); const skyDome = new THREE.Mesh(new THREE.SphereGeometry(950, 32, 18), skyMaterial); skyDome.renderOrder = -1; scene.add(skyDome);
applicationResources.track(skyDome);

const vehicleLayer = new THREE.Group(); scene.add(vehicleLayer); let track = createTrack({ THREE, renderer, scene, definition: getTrackDefinition(savedTrack) });
const garagePreviewScene = new THREE.Scene();
garagePreviewScene.background = new THREE.Color(0x101923);
garagePreviewScene.environment = scene.environment;
garagePreviewScene.environmentIntensity = scene.environmentIntensity;
garagePreviewScene.add(
    new THREE.HemisphereLight(0xdff4ff, 0x25313b, 1.65),
);
const garagePreviewKey = new THREE.DirectionalLight(0xfff0d7, 3.2);
garagePreviewKey.position.set(-4, 7, 5);
garagePreviewScene.add(garagePreviewKey);
const garagePreviewFill = new THREE.DirectionalLight(0x57cde8, 1.4);
garagePreviewFill.position.set(5, 3, -4);
garagePreviewScene.add(garagePreviewFill);
const garagePreviewFloor = new THREE.Mesh(
    new THREE.CircleGeometry(7, 48),
    new THREE.MeshStandardMaterial({ color: 0x18232c, roughness: 0.82, metalness: 0.08 }),
);
garagePreviewFloor.rotation.x = -Math.PI / 2;
garagePreviewFloor.position.y = 0.015;
garagePreviewFloor.receiveShadow = true;
garagePreviewScene.add(garagePreviewFloor);
applicationResources.track(garagePreviewFloor);
const garagePreviewCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
garagePreviewCamera.position.set(4.5, 2.8, 6.4);
garagePreviewCamera.lookAt(0, 0.82, 0);
const garagePreviewVehicle = createRivalVehicle({
    THREE, world: garagePreviewScene, color: getVehicleDefinition("sport").color,
    vehicleId: "sport", quality: initialQuality.level,
});
garagePreviewVehicle.rotation.y = -0.22;
let garagePreviewAssetHandle = null;
let garagePreviewVisible = false;
function resizeRenderer() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    if (garagePreviewVisible) {
        const { width, height } = $("garagePreview").getBoundingClientRect();
        if (width <= 0 || height <= 0) return;
        garagePreviewCamera.aspect = width / height;
        garagePreviewCamera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        return;
    }
    renderer.setSize(innerWidth, innerHeight, false);
}
function setGaragePreviewVisible(visible) {
    garagePreviewVisible = visible;
    const target = $(visible ? "garagePreview" : "game");
    if (renderer.domElement.parentElement !== target) target.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    resizeRenderer();
}
let appDisposed = false;
const player = createPlayerVehicle({ THREE, world: vehicleLayer, vehicleId: "sport", quality: initialQuality.level });
let requestedPlayerVehicleId = player.vehicleId;
let playerAssetHandle = null;
const playerModelRequests = createVehicleModelRequestController({
    getVehicleId: () => requestedPlayerVehicleId,
    applyModel: (model, modelConfig, handle, vehicleId) => {
        const previousHandle = playerAssetHandle;
        player.setTypeAndModel(vehicleId, model, modelConfig);
        playerAssetHandle = handle;
        previousHandle?.release();
    },
    isAlive: () => !appDisposed,
    onApplied: (vehicleId) => {
        requestedPlayerVehicleId = vehicleId;
        $("carSelect").value = vehicleId;
        hud.setGarageInfo(getVehicleDefinition(vehicleId).description);
        syncVehicleCustomizationControls();
    },
    onError: (error, vehicleId) => {
        requestedPlayerVehicleId = player.vehicleId;
        $("carSelect").value = player.vehicleId;
        hud.setGarageInfo(getVehicleDefinition(player.vehicleId).description);
        updateGarageConfigurationReadouts();
        console.error(`Failed to apply the visual model for "${vehicleId}".`, error);
        hud.showToast(`No se pudo cargar el modelo de ${getVehicleDefinition(vehicleId).name}.`);
    },
});
const garagePreviewModelRequests = createVehicleModelRequestController({
    getVehicleId: () => requestedPlayerVehicleId,
    applyModel: (model, modelConfig, handle, vehicleId) => {
        const previousHandle = garagePreviewAssetHandle;
        garagePreviewVehicle.setType(vehicleId);
        garagePreviewVehicle.setModel(model, modelConfig);
        garagePreviewVehicle.setCustomization(player.customization);
        garagePreviewAssetHandle = handle;
        previousHandle?.release();
    },
    isAlive: () => !appDisposed,
    onError: (error, vehicleId) => {
        console.error(`Failed to update the garage preview for "${vehicleId}".`, error);
    },
});
const rivalColors = [0xe63d37, 0xffc928, 0x9c70e8, 0xeeeeee];
const rivals = rivalColors.map((color, i) => {
    const slot = getStartingGridSlot(i, track.length);
    return {
        mesh: createRivalVehicle({
            THREE, world: vehicleLayer, color, vehicleId: rivalVehicleIds[i], quality: initialQuality.level,
        }),
        t: slot.t, lap: 0, finished: false, topSpeed: 42 + i * 3, offset: slot.offset,
    };
});
const vehiclePreloadResults = [...vehiclePreloads.values()].map((preload) => preload.ready);
Promise.allSettled(vehiclePreloadResults).then(async (results) => {
    if (appDisposed) {
        for (const preload of vehiclePreloads.values()) preload.release();
        return;
    }
    const rejected = results.find((result) => result.status === "rejected");
    if (rejected) {
        for (const preload of vehiclePreloads.values()) preload.release();
        throw rejected.reason;
    }
    const startupHandles = [];
    try {
        const startupPlayerId = requestedPlayerVehicleId;
        const playerLoad = await acquireVehicleAsset(getVehicleDefinition(startupPlayerId));
        if (requestedPlayerVehicleId === startupPlayerId) {
            startupHandles.push(playerLoad.handle);
            playerAssetHandle = playerLoad.handle;
            player.setTypeAndModel(startupPlayerId, playerLoad.handle.asset.model, playerLoad.modelConfig);
        } else {
            playerLoad.handle.release();
        }

        for (const rival of rivals) {
            const loaded = await acquireVehicleAsset(getVehicleDefinition(rival.mesh.vehicleId));
            startupHandles.push(loaded.handle);
            rival.mesh.setModel(loaded.handle.asset.model, loaded.modelConfig);
            rival.assetHandle = loaded.handle;
        }

        const previewVehicleId = requestedPlayerVehicleId;
        const previewLoad = await acquireVehicleAsset(getVehicleDefinition(previewVehicleId));
        if (requestedPlayerVehicleId === previewVehicleId) {
            startupHandles.push(previewLoad.handle);
            garagePreviewAssetHandle = previewLoad.handle;
            garagePreviewVehicle.setType(previewVehicleId);
            garagePreviewVehicle.setModel(previewLoad.handle.asset.model, previewLoad.modelConfig);
            garagePreviewVehicle.setCustomization(player.customization);
        } else {
            previewLoad.handle.release();
        }
    } catch (error) {
        for (const handle of startupHandles) handle.release();
        if (startupHandles.includes(playerAssetHandle)) playerAssetHandle = null;
        if (startupHandles.includes(garagePreviewAssetHandle)) garagePreviewAssetHandle = null;
        for (const rival of rivals) {
            if (startupHandles.includes(rival.assetHandle)) rival.assetHandle = null;
        }
        throw error;
    }
    for (const preload of vehiclePreloads.values()) preload.release();
    $("assetLoading").hidden = true;
}).catch((error) => {
    $("assetLoading").textContent = `No se pudo preparar el modelo local de respaldo. ${error.message}`;
    $("assetLoading").classList.add("error");
    console.error("Failed to load the bundled fallback vehicle model.", error);
});
installRoadLighting(THREE,player.root,1);
for (const rival of rivals) installRoadLighting(THREE,rival.mesh,-1);
const particles = new ParticlePool({ scene, quality: initialQuality.level }); const followCamera = new FollowCamera(camera); followCamera.setVehicleVisual(player.visual, player.cockpit); const hud = new Hud(); const crashSequence = new CrashSequence({ camera: followCamera, particles, hud });
let weather = "sun", timeMode = "day", clockHour = 12, dayCycle = false, started = false, paused = false, soundOn = true; let currentSnapshot = { speed: 0, gear: 1, distance: 0, clock: 0, position: new THREE.Vector3(), steer: 0 };
const audio = new AudioManager();
$("mixPanel").addEventListener("keydown",event=>event.stopPropagation());
$("mixPanel").addEventListener("toggle",()=>input.clear());
$("mixMute").onclick=()=>$("soundBtn").click();
for (const slider of document.querySelectorAll("[data-mix]")) {
    const channel = slider.dataset.mix;
    const storageKey = "f1.audio." + channel;
    try {
        const saved = localStorage.getItem(storageKey);
        if (saved !== null && Number.isFinite(Number(saved))) slider.value = saved;
    } catch { /* Storage is optional. */ }
    function applyVolume() {
        audio.setVolume(channel, slider.valueAsNumber / 100);
        slider.nextElementSibling.value = slider.value + "%";
    }
    applyVolume();
    slider.addEventListener("input", () => {
        applyVolume();
        try { localStorage.setItem(storageKey, slider.value); } catch { /* Private browsing. */ }
    });
}

async function initAudio() { try { await audio.init(); audio.setEnabled(soundOn); } catch { /* audio optional */ } }
function updateAudio(dt = 0.016) { audio.update(currentSnapshot, input.state(), dt); }
function updateLighting() { const night = timeMode === "night" || (dayCycle && (clockHour < 6 || clockHour > 19)); const sunset = timeMode === "sunset" || (dayCycle && clockHour > 17 && clockHour < 20); const lightMode = night ? "night" : sunset ? "sunset" : "day"; if (document.body.dataset.light !== lightMode) document.body.dataset.light = lightMode; track.setNight(night); if (player.root.userData.roadBeams) player.root.userData.roadBeams.visible = night; for (const rival of rivals) { const beams = rival.mesh.userData.roadBeams; if (beams) beams.visible = night; } sun.intensity = night ? 0.18 : sunset ? 1.65 : 3; hemi.intensity = night ? 0.28 : sunset ? 0.85 : 1.65; sun.color.set(night ? 0x8da9ff : sunset ? 0xff9a61 : 0xffe4b5); scene.background.set(night ? 0x07142d : sunset ? 0xd98767 : track.definition.palette.sky); skyMaterial.color.set(night ? 0x25334e : sunset ? 0xffa16a : 0xffffff); scene.fog = scene.fog || new THREE.Fog(track.definition.palette.fog, 260, 1000); scene.fog.color.copy(scene.background); const fogRange = track.definition.fogRange; if (fogRange) { scene.fog.color.set(night ? 0x303d4a : sunset ? 0xbca69b : track.definition.palette.fog); scene.fog.near = fogRange[0]; scene.fog.far = fogRange[1]; } else { scene.fog.near = 260; scene.fog.far = 1000; } renderer.toneMappingExposure = night ? 0.8 : sunset ? 1.05 : 1.12; sun.position.set(night ? -35 : -100, night ? 55 : 150, 70); sun.castShadow = quality.preset.shadows && !night; }
function setTime(mode) { timeMode = mode; clockHour = mode === "night" ? 0 : mode === "sunset" ? 18 : 12; updateLighting(); }
function setWeather(next) { weather = next; quality.setWeather(weather); track.roadMat.roughness = weather === "rain" ? 0.24 : 0.72; track.roadMat.clearcoat = weather === "rain" ? 0.7 : 0.35; track.roadMat.clearcoatRoughness = weather === "rain" ? 0.08 : 0.3; track.roadMat.color.set(weather === "rain" ? 0x879297 : 0xffffff); hud.showToast(weather === "rain" ? "Lluvia activada: cuidado con el agarre." : "Clima soleado activado."); }

let physics;
function getStandings(snapshot = currentSnapshot) {
    return getRaceStandings(
        { lap: snapshot.lap ?? physics.lap, t: snapshot.road?.t ?? 0, vehicleId: player.vehicleId },
        rivals.map((rival) => ({
            lap: rival.lap,
            t: rival.t,
            disposed: rival.mesh.userData.disposed,
            vehicleId: rival.mesh.vehicleId,
        })),
    );
}
function getRaceHud() {
    const standings = getStandings();
    const position = standings.findIndex((racer) => racer.isPlayer) + 1;
    const lap = Math.max(1, Math.min(TOTAL_LAPS, currentSnapshot.lap ?? physics.lap));
    return {
        position,
        racers: standings.length,
        lap,
        totalLaps: TOTAL_LAPS,
        lapsLeft: Math.max(0, TOTAL_LAPS - Math.max(0, (currentSnapshot.lap ?? physics.lap) - 1)),
        gap: getRaceGapText(standings),
    };
}
function openGarage() {
    started = false; paused = false; physics.stop(); input.clear();
    audio.pauseEngine(); audio.startMenuMusic();
    setGaragePreviewVisible(true);
    hud.setPaused(false); hud.showRaceControls(false); hud.showRaceOver(false); hud.showMenu(true);
}
function finishRace(snapshot, playerFinished = true) {
    const standings = getStandings(snapshot);
    const position = standings.findIndex((racer) => racer.isPlayer) + 1;
    const lapsCompleted = Math.max(0, Math.min(TOTAL_LAPS, (snapshot.lap ?? physics.lap) - 1));
    const podium = position <= 3;
    started = false; paused = false; physics.stop(); input.clear();
    setGaragePreviewVisible(false);
    audio.pauseEngine(); audio.pauseMusic();
    hud.setPaused(false); hud.showRaceControls(false); hud.showMenu(false);
    hud.setRaceResult(
        {
            title: playerFinished ? "¡BUEN TRABAJO!" : "¡A SEGUIR!",
            message: playerFinished
                ? `Terminaste ${position}.º de ${standings.length} después de ${lapsCompleted} vueltas.`
                : "Todos los rivales completaron la carrera antes que tú.",
            position,
            pilots: standings.length,
            lapsCompleted,
            podium,
            classification: standings.map((racer, index) => ({
                position: index + 1,
                name: getVehicleDefinition(racer.vehicleId).name,
                isPlayer: racer.isPlayer,
            })),
        },
    );
    hud.showRaceOver(true);
}
function toggleRacePause() {
    if (!started) return;
    paused = !paused;
    input.clear();
    if (paused) {
        physics.pause(); audio.pauseEngine(); audio.pauseMusic();
    } else {
        physics.resume();
        const musicResume = audio.resumeMusic();
        if (musicResume) musicResume.catch((error) => {
            if (error.name !== "AbortError") hud.showToast("No se pudo reanudar la música.");
        });
    }
    hud.setPaused(paused);
}
async function startRace() {
    await initAudio();
    setGaragePreviewVisible(false);
    audio.startRaceMusic(); resetRivals(); physics.start();
    started = true; paused = false;
    hud.setPaused(false); hud.showRaceControls(true); hud.showRaceOver(false); hud.showMenu(false);
    setWeather($("weather").value); setTime($("timeMode").value);
    hud.showToast(`¡A correr! Completa ${TOTAL_LAPS} vueltas y alcanza a tus rivales.`);
}
function handleAction(action) {
    if (paused && !["pause", "garage"].includes(action)) return;
    if (action === "pause") toggleRacePause();
    if (action === "reset") { physics.reset(); audio.event("reset"); hud.showToast("Vehículo recolocado."); }
    if (action === "camera") { followCamera.toggle(); const cameraLabel = ["CHASE", "CERCANA", "COCKPIT"][followCamera.mode]; hud.setText("cameraBtn", `CAM: ${cameraLabel}`); hud.showToast(`Cámara: ${cameraLabel.toLowerCase()}.`); }
    if (action === "cycle") { dayCycle = !dayCycle; hud.showToast(dayCycle ? "Ciclo día/noche activado" : "Ciclo día/noche pausado"); }
    if (action === "garage") openGarage();
}
const input = new InputManager({ onAction: handleAction });

function updateRivals(dt) {
    const difficulty=$("difficulty").value;
    const pace = difficulty === "hard" ? 1 : difficulty === "easy" ? 0.72 : 0.88;
    const wet = weather === "rain";
    for(const rival of rivals) {
        if (rival.mesh.userData.disposed) continue;
        if (rival.finished) continue;
        rival.contactBrake=Math.max(0,(rival.contactBrake||0)-dt);
        const target = Math.min(rival.topSpeed, track.cornerSpeed(rival.t, wet)) * pace * (rival.contactBrake ? 0.62 : 1);
        const previous=rival.pace??target;
        rival.pace = previous + THREE.MathUtils.clamp(target - previous, -(wet ? 8 : 11) * dt, (wet ? 4 : 6) * dt);
        const previousT = rival.t;
        rival.t=(rival.t+rival.pace*dt/track.length)%1;
        if (rival.t < previousT - 0.55 && rival.pace > 5) {
            rival.lap++;
            if (rival.lap > TOTAL_LAPS) {
                rival.finished = true;
                rival.pace = 0;
            }
        }
        const {p,tan}=track.moveAlong(rival.t,rival.offset);
        rival.heading=Math.atan2(tan.x,tan.z);
        rival.vx=tan.x*rival.pace; rival.vz=tan.z*rival.pace;
        rival.mesh.position.copy(p);
        groundVehicle(rival.mesh,rival.mesh.userData.wheels,track,rival.t,rival.heading+Math.PI,1);
        for(const wheel of rival.mesh.userData.wheels) wheel.rotation.x-=rival.pace*dt/.43;
        const braking=previous-rival.pace>.3*dt;
        for(const lamp of rival.mesh.userData.brakes) lamp.emissiveIntensity=braking?6:.5;
        brakeGlow(THREE,rival.mesh,-1,braking);
    }
}

function resetRivals() {
    rivals.forEach((rival, index) => {
        const slot = getStartingGridSlot(index, track.length);
        rival.t = slot.t;
        rival.lap = 0;
        rival.finished = false;
        rival.pace = undefined;
        rival.contactBrake = 0;
        rival.offset = slot.offset;
    });
    updateRivals(0);
}
function updateRain(dt) { if (weather !== "rain" || !track.rain.visible) return; const attribute = track.rain.geometry.attributes.position, count = track.rain.activeCount; for (let i = 0; i < count; i++) { attribute.array[i * 3] += currentSnapshot.position.x * 0.0005; attribute.array[i * 3 + 1] -= 38 * dt; if (attribute.array[i * 3 + 1] < 0) { attribute.array[i * 3 + 1] = 40 + Math.random() * 8; attribute.array[i * 3] = currentSnapshot.position.x + (Math.random() - 0.5) * 90; attribute.array[i * 3 + 2] = currentSnapshot.position.z + (Math.random() - 0.5) * 90; } } attribute.needsUpdate = true; track.rain.position.set(currentSnapshot.position.x, 0, currentSnapshot.position.z); }

function switchTrack(trackId) {
    const definition = getTrackDefinition(trackId); if (definition.id === track.id) return;
    started = false; paused = false;
    physics.stop();
    const previous = track;
    track = createTrack({ THREE, renderer, scene, definition });
    previous.dispose();
    followCamera.setCollisionRoot(track.world);
    physics.setTrack(track);
    currentSnapshot = physics.snapshot();
    resetRivals();
    quality.setTrack(track);
    hud.setValue("trackSelect", track.id);
    hud.setTrackInfo(definition.name, definition.description);
    hud.setPaused(false); hud.showRaceControls(false);
    hud.showMenu(true);
    setWeather($("weather").value);
    updateLighting();
    try { localStorage.setItem("f1Track", track.id); } catch { /* private browsing */ }
    hud.showToast(`Pista cargada: ${definition.name}.`);
}

physics = new VehiclePhysics({ track, player, rivals, input, camera: followCamera, particles, difficulty: () => $("difficulty").value, onImpact: (strength, normal) => followCamera.triggerShake(strength, normal), onCrash: (event) => crashSequence.trigger(event), onAudio: (event) => audio.event(event.type, event), onToast: (text) => hud.showToast(text), onFinish: finishRace }); physics.reset();
currentSnapshot = physics.snapshot();
resetRivals();
const quality = new QualityManager({ renderer, sun, world: track.world, rain: track.rain, puddles: track.puddles, getWeather: () => weather, onLevelChange: (level, mode, preset, levelChanged) => { if (levelChanged) { player.setQuality(level); garagePreviewVehicle.setQuality(level); for (const rival of rivals) { if (!rival.mesh.userData.disposed) rival.mesh.setQuality(level); } particles.setQuality(level); } hud.setText("qualityLabel", mode === "auto" ? `AUTO · ${preset.label}` : preset.label); } });
hud.setValue("quality", quality.mode); hud.setValue("trackSelect", track.id); hud.setTrackInfo(track.definition.name, track.definition.description); followCamera.setCollisionRoot(track.world); quality.applyLevel(quality.level);

hud.bindQuality((mode) => { quality.setMode(mode); hud.showToast(mode === "auto" ? "Calidad automática: se adapta al rendimiento." : `Calidad gráfica: ${quality.preset.label}.`); }); hud.bindTrack(switchTrack);
hud.bind("cameraBtn", "click", () => handleAction("camera"));
hud.bind("pauseRace", "click", toggleRacePause);
hud.bind("resumeRace", "click", toggleRacePause);
hud.bind("endRace", "click", openGarage);
function updateColorReadout(inputId, outputId) {
    hud.setText(outputId, $(inputId).value.toUpperCase());
}
function syncVehicleCustomizationControls() {
    const customization = player.customization;
    $("raceNumber").setCustomValidity("");
    $("primaryColor").value = `#${new THREE.Color(customization.primaryColor).getHexString()}`;
    $("secondaryColor").value = `#${new THREE.Color(customization.secondaryColor).getHexString()}`;
    $("wheelColor").value = `#${new THREE.Color(customization.wheelColor).getHexString()}`;
    $("paintFinish").value = customization.finish;
    $("carbonFiber").checked = customization.carbonFiber;
    const vinyl = customization.vinyl || {};
    $("raceNumber").value = vinyl.number ?? "";
    $("vinylLogo").value = vinyl.logo ?? "";
    $("vinylPattern").value = vinyl.pattern ?? "none";
    $("vinylStripes").checked = Boolean(vinyl.stripes);
    updateColorReadout("primaryColor", "primaryColorValue");
    updateColorReadout("secondaryColor", "secondaryColorValue");
    updateColorReadout("wheelColor", "wheelColorValue");
    updateGarageConfigurationReadouts();
}
function setPlayerAndPreviewCustomization(patch) {
    player.setCustomization(patch);
    garagePreviewVehicle.setCustomization(player.customization);
}
function updateGarageConfigurationReadouts() {
    const vehicle = $("carSelect");
    const selectedVehicleName = vehicle.selectedOptions[0]?.textContent.trim() || "Vehículo";
    const categories = {
        sport: "GT · DEPORTIVO",
        rally: "RALLY · TODOTERRENO",
        classic: "CLÁSICO · RETRO",
        corolla: "COMPACTO · ESTABLE",
        gtr: "DEPORTIVO · ALTO RENDIMIENTO",
        supra: "DEPORTIVO · GT",
        "iso-grifo": "CLÁSICO · GT",
        "low-poly": "DEPORTIVO · LIGERO",
    };
    const modelNames = {
        "iso-grifo": "ISO GRIFO",
        "low-poly": "LOW POLY CAR",
    };
    $("garageVehicleName").textContent = selectedVehicleName.replace(/^[·\s]+/, "");
    $("garageVehicleCategory").textContent = categories[vehicle.value] || "CONFIGURACIÓN DE CARRERA";
    $("garageVehicleId").textContent = vehicle.value.toUpperCase();
    $("garageVehicleModel").textContent = modelNames[vehicle.value] || "FERRARI 458";
    $("garagePrimarySwatch").style.backgroundColor = $("primaryColor").value;
    $("garageSecondarySwatch").style.backgroundColor = $("secondaryColor").value;
    $("garageWheelSwatch").style.backgroundColor = $("wheelColor").value;

    const setupHints = {
        trackSelect: ["trackSetupHint", (option) => option.textContent.trim()],
        weather: ["weatherSetupHint", (option) => option.value === "rain" ? "Pista mojada · agarre reducido" : "Pista seca · agarre estable"],
        timeMode: ["timeSetupHint", (option) => ({
            day: "Luz natural · visibilidad clara",
            sunset: "Luz cálida de última hora",
            night: "Carrera nocturna · luces activas",
        })[option.value]],
        difficulty: ["difficultySetupHint", (option) => ({
            easy: "Ritmo relajado",
            normal: "Ritmo equilibrado",
            hard: "Rivales de ritmo alto",
        })[option.value]],
    };
    for (const [selectId, [hintId, describe]] of Object.entries(setupHints)) {
        const select = $(selectId);
        $(hintId).textContent = describe(select.selectedOptions[0]);
    }
}
function applyVinylControls() {
    const number = $("raceNumber").value.trim();
    const numberInput = $("raceNumber");
    if (number && !/^[\w-]{1,4}$/.test(number)) {
        numberInput.setCustomValidity("Usa de 1 a 4 letras, números o guiones.");
        numberInput.reportValidity();
        return;
    }
    numberInput.setCustomValidity("");
    const logo = $("vinylLogo").value.trim();
    const pattern = $("vinylPattern").value;
    const stripes = $("vinylStripes").checked;
    const vinyl = {
        ...(player.customization.vinyl || {}),
        number: number || undefined,
        logo: logo || undefined,
        pattern: pattern === "none" ? undefined : pattern,
        stripes,
    };
    setPlayerAndPreviewCustomization({
        vinyl: number || logo || pattern !== "none" || stripes ? vinyl : null,
    });
}
syncVehicleCustomizationControls();
hud.bind("primaryColor", "input", () => updateColorReadout("primaryColor", "primaryColorValue"));
hud.bind("secondaryColor", "input", () => updateColorReadout("secondaryColor", "secondaryColorValue"));
hud.bind("wheelColor", "input", () => updateColorReadout("wheelColor", "wheelColorValue"));
hud.bind("primaryColor", "change", (event) => setPlayerAndPreviewCustomization({ primaryColor: event.target.value }));
hud.bind("secondaryColor", "change", (event) => setPlayerAndPreviewCustomization({ secondaryColor: event.target.value }));
hud.bind("wheelColor", "change", (event) => setPlayerAndPreviewCustomization({ wheelColor: event.target.value }));
hud.bind("paintFinish", "change", (event) => setPlayerAndPreviewCustomization({ finish: event.target.value }));
hud.bind("carbonFiber", "change", (event) => setPlayerAndPreviewCustomization({ carbonFiber: event.target.checked }));
for (const id of ["raceNumber", "vinylLogo", "vinylPattern", "vinylStripes"]) {
    hud.bind(id, "change", applyVinylControls);
}
hud.bind("resetCustomization", "click", () => {
    player.resetCustomization();
    garagePreviewVehicle.setCustomization(player.customization);
    syncVehicleCustomizationControls();
    hud.showToast("Personalización restaurada.");
});
hud.bind("carSelect", "change", (event) => {
    const vehicleId = event.target.value;
    if (vehicleId === requestedPlayerVehicleId) return;
    requestedPlayerVehicleId = vehicleId;
    playerModelRequests.request(vehicleId, acquireVehicleModelRequest(getVehicleDefinition(vehicleId)));
    garagePreviewModelRequests.request(vehicleId, acquireVehicleModelRequest(getVehicleDefinition(vehicleId)));
});
for (const id of ["carSelect", "trackSelect", "weather", "timeMode", "difficulty"]) {
    hud.bind(id, "change", updateGarageConfigurationReadouts);
}
for (const id of ["primaryColor", "secondaryColor", "wheelColor"]) {
    hud.bind(id, "input", updateGarageConfigurationReadouts);
}
hud.bind("prevCar", "click", () => { $("carSelect").value = getNextVehicleId($("carSelect").value, -1); $("carSelect").dispatchEvent(new Event("change")); });
hud.bind("nextCar", "click", () => { $("carSelect").value = getNextVehicleId($("carSelect").value); $("carSelect").dispatchEvent(new Event("change")); });
hud.bind("weather", "change", (event) => setWeather(event.target.value));
hud.bind("timeMode", "change", (event) => { dayCycle = false; setTime(event.target.value); });
hud.bind("soundBtn", "click", () => { soundOn = !soundOn; $("mixMute").textContent=soundOn?"Silenciar":"Activar sonido"; hud.setText("soundBtn", soundOn ? "🔊 Sonido: activado" : "🔇 Sonido: apagado"); audio.setEnabled(soundOn); });
hud.bind("start", "click", startRace);
hud.bind("retry", "click", startRace);
hud.bind("backToGarage", "click", openGarage);

document.addEventListener("pointerdown", (event) => { if (started || event.target.closest("#start")) return; initAudio().then(() => { if (!started) audio.startMenuMusic(); }); }, { once: true });

let last = performance.now(), frameIndex = 0, perfTime = 0, perfFrames = 0, fps = 0, frameTime = 0, animationFrameId = 0;
const mirrorCamera = new THREE.PerspectiveCamera(36, 4, 0.15, 800);
const mirrorTarget = new THREE.Vector3();
const rearGlass = $("rearGlass");
const mirrorContext = rearGlass.getContext("2d");
let nextMirrorFrame = 0;
function updateInterior(now) {
    if (!started || followCamera.mode !== 2) return;
    const angle = -45 * (currentSnapshot.steer || 0);
    const wheel = $("touringWheel");
    wheel.style.transform = "rotate(" + angle + "deg)";
    const drawing = wheel.contentDocument;
    drawing?.getElementById("leftSleeve")?.setAttribute("transform", "rotate(" + (-angle*.78) + " 73 222)");
    drawing?.getElementById("rightSleeve")?.setAttribute("transform", "rotate(" + (-angle*.78) + " 387 222)");
    if (now < nextMirrorFrame) return;
    nextMirrorFrame = now + 80;
    $("revBand").value = Number($("cockpitRpm").textContent);
    $("dashAudio").textContent = soundOn && audio.levels.master > 0 && audio.levels.music > 0
        ? (audio.currentTrack?.title ?? "Sin señal") : "Música silenciada";
    $("dashTrack").textContent = track.definition.name;
    const chassis = player.root;
    mirrorCamera.position.copy(chassis.localToWorld(mirrorTarget.set(0,1.38,-1.6)));
    mirrorCamera.up.set(0,1,0).applyQuaternion(chassis.quaternion);
    mirrorCamera.lookAt(chassis.localToWorld(mirrorTarget.set(0,1,-35)));
    const ratio = renderer.getPixelRatio();
    renderer.setViewport(0,0,rearGlass.width/ratio,rearGlass.height/ratio);
    renderer.setScissor(0,0,rearGlass.width/ratio,rearGlass.height/ratio);
    renderer.setScissorTest(true);
    renderer.render(scene,mirrorCamera);
    mirrorContext.drawImage(renderer.domElement,0,renderer.domElement.height-rearGlass.height,rearGlass.width,rearGlass.height,0,0,rearGlass.width,rearGlass.height);
    renderer.setScissorTest(false);
    renderer.setViewport(0,0,innerWidth,innerHeight);
}
function animate(now) {
    if (appDisposed) return;
    animationFrameId = requestAnimationFrame(animate);
    const realDt = Math.min((now - last) / 1000, 0.04);
    last = now; frameIndex++;
    const timeScale = paused ? 0 : crashSequence.update(realDt);
    const dt = realDt * timeScale;
    if (started && !paused) {
        const steps = Math.max(1, Math.ceil(dt * 120));
        for (let step = 0; step < steps; step++) {
            updateRivals(dt / steps);
            currentSnapshot = physics.update(dt / steps, weather);
            if (!started) break;
            if (allRivalsFinished(rivals.map((rival) => ({
                disposed: rival.mesh.userData.disposed,
                finished: rival.finished,
            })))) {
                finishRace(currentSnapshot, false);
                break;
            }
        }
        if (started) {
            if (dayCycle) {
                clockHour = (clockHour + dt * 0.03) % 24;
                timeMode = clockHour < 6 || clockHour > 19 ? "night" : clockHour > 17 ? "sunset" : "day";
                updateLighting();
            }
            updateRain(dt);
            updateAudio();
        }
    }
    particles.update(paused ? 0 : realDt);
    if (frameIndex % quality.preset.mapEvery === 0) hud.drawMap($("minimap"), track, currentSnapshot, rivals);
    updateInterior(now);
    if (garagePreviewVisible) {
        garagePreviewVehicle.rotation.y += realDt * 0.1;
        renderer.render(garagePreviewScene, garagePreviewCamera);
    } else {
        renderer.render(scene, camera);
    }
    perfTime += realDt; perfFrames++;
    if (perfTime >= 0.5) {
        fps = perfFrames / perfTime; frameTime = 1000 / fps;
        perfTime = 0; perfFrames = 0;
    }
    const change = quality.update(realDt, started && !paused);
    if (change) hud.showToast(change === "down" ? `Rendimiento bajo: detalles ${quality.preset.label.toLowerCase()}.` : `Rendimiento estable: detalles ${quality.preset.label.toLowerCase()}.`);
    hud.update(currentSnapshot, {
        fps, frameTime, inputLatency: input.lastLatency,
        qualityLabel: quality.mode === "auto" ? `AUTO · ${quality.preset.label}` : quality.preset.label,
        race: started ? getRaceHud() : null,
    });
}
addEventListener("resize", resizeRenderer);
setGaragePreviewVisible(true);
setWeather("sun"); setTime("day"); hud.drawMap($("minimap"), track, currentSnapshot, rivals); animationFrameId = requestAnimationFrame(animate);
function disposeGame() {
    if (appDisposed) return;
    appDisposed = true;
    playerModelRequests.destroy();
    garagePreviewModelRequests.destroy();
    cancelAnimationFrame(animationFrameId);
    started = false; paused = false;
    physics.stop();
    followCamera.setVehicleVisual(null, null);
    followCamera.setCollisionRoot(null);
    track.dispose();
    player.dispose();
    playerAssetHandle?.release();
    playerAssetHandle = null;
    garagePreviewVehicle.dispose();
    garagePreviewAssetHandle?.release();
    garagePreviewAssetHandle = null;
    for (const rival of rivals) {
        rival.mesh.dispose();
        rival.assetHandle?.release();
        rival.assetHandle = null;
    }
    particles.dispose();
    scene.environment = null;
    scene.clear();
    garagePreviewScene.environment = null;
    garagePreviewScene.clear();
    vehicleAssetCache.dispose();
    applicationResources.dispose();
    disposeSharedCarResources();
    renderer.dispose();
}
addEventListener("pagehide", (event) => { if (!event.persisted) disposeGame(); });
