const $ = (id) => document.getElementById(id);
const counterFrames = new WeakMap();

function animateCounter(element) {
    const target = Number(element.dataset.countUp);
    const previousFrame = counterFrames.get(element);
    if (previousFrame) cancelAnimationFrame(previousFrame);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        element.textContent = String(target);
        return;
    }

    const startedAt = performance.now();
    const duration = 650;
    const update = (now) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - (1 - progress) ** 3;
        element.textContent = String(Math.round(target * eased));
        if (progress < 1) {
            counterFrames.set(element, requestAnimationFrame(update));
        } else {
            counterFrames.delete(element);
        }
    };
    element.textContent = "0";
    counterFrames.set(element, requestAnimationFrame(update));
}

export class Hud {
    constructor() { this.toastTimer = 0; this.lastUiUpdate = 0; }

    bindQuality(onChange) { $("quality").addEventListener("change", (event) => onChange(event.target.value)); }
    bindTrack(onChange) { $("trackSelect").addEventListener("change", (event) => onChange(event.target.value)); }
    bind(id, event, handler) { $(id).addEventListener(event, handler); }
    value(id) { return $(id).value; }
    setValue(id, value) { $(id).value = value; }
    setText(id, text) { $(id).textContent = text; }
    showMenu(visible) { $("menu").style.display = visible ? "grid" : "none"; }
    showRaceOver(visible) {
        const screen = $("raceOver");
        screen.style.display = visible ? "grid" : "none";
        screen.classList.remove("results-enter");
        if (!visible) return;
        void screen.offsetWidth;
        screen.classList.add("results-enter");
        for (const counter of screen.querySelectorAll("[data-count-up]")) animateCounter(counter);
    }
    showRaceControls(visible) { $("raceStatus").hidden = !visible; $("pauseRace").hidden = !visible; }
    setPaused(paused) { $("pauseRace").textContent = paused ? "CONTINUAR" : "PAUSAR"; $("pauseOverlay").hidden = !paused; }
    setRaceResult(result) {
        $("raceOver").dataset.podium = String(result.podium);
        this.setText("raceResultTitle", result.title);
        this.setText("raceResultMessage", result.message);
        this.setText("raceResultPosition", `P${result.position}`);
        this.setText("raceResultPositionStat", `P${result.position}`);
        this.setText("raceResultPlace", `${result.position}.º LUGAR`);
        $("raceResultPilots").dataset.countUp = String(result.pilots);
        $("raceResultLaps").dataset.countUp = String(result.lapsCompleted);
        this.setText("raceResultPodium", result.podium ? "SÍ" : "NO");
        this.setText("raceResultPodiumLabel", result.podium ? "PODIO CONSEGUIDO" : "PODIO NO CONSEGUIDO");

        const list = $("raceStandings");
        list.replaceChildren(...result.classification.map((racer) => {
            const row = document.createElement("li");
            row.className = `classification-row${racer.isPlayer ? " is-player" : ""}`;
            const place = document.createElement("span");
            place.className = "classification-place";
            place.textContent = `P${racer.position}`;
            const name = document.createElement("span");
            name.className = "classification-name";
            name.textContent = racer.name;
            const tag = document.createElement("span");
            tag.className = "classification-tag";
            tag.textContent = racer.isPlayer ? "TÚ" : "";
            row.append(place, name, tag);
            return row;
        }));
    }
    setGarageInfo(text) { $("garageInfo").textContent = text; }
    setTrackInfo(name, description) { $("trackInfo").textContent = `${name} · ${description}`; }

    showImpactFlash(strong = false) {
        const flash = $("impactFlash");
        flash.classList.toggle("strong", strong); flash.classList.remove("active"); void flash.offsetWidth; flash.classList.add("active");
    }

    showToast(text) {
        $("toast").textContent = text; $("toast").style.display = "block";
        clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => { $("toast").style.display = "none"; }, 2200);
    }

    update(snapshot, { fps, frameTime, inputLatency, qualityLabel, race }) {
        const now = performance.now();
        if (now - this.lastUiUpdate < 50) return;
        this.lastUiUpdate = now;
        this.setText("speed", Math.round(snapshot.speed * 3.6)); this.setText("gear", snapshot.gear); this.setText("distance", (snapshot.distance / 1000).toFixed(1));
        this.setText("cockpitSpeed", Math.round(snapshot.speed * 3.6)); this.setText("cockpitGear", snapshot.gear);
        this.setText("cockpitRpm", Math.round(Math.min(9999, 900 + Math.abs(snapshot.velocity || 0) / 76 * 8100)));
        const hours = Math.floor((12 + snapshot.clock * 0.03) % 24); const minutes = Math.floor(((12 + snapshot.clock * 0.03) % 1) * 60);
        this.setText("clock", `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`);
        if (fps != null) this.setText("fps", Math.round(fps)); if (frameTime != null) this.setText("frameTime", `${Math.round(frameTime)} ms`);
        if (inputLatency != null) this.setText("inputLatency", `${Math.round(inputLatency)} ms`); if (qualityLabel) this.setText("qualityLabel", qualityLabel);
        if (race) {
            this.setText("racePosition", `${race.position}.º / ${race.racers}`);
            this.setText("raceLap", `${race.lap} / ${race.totalLaps}`);
            this.setText("raceLapsLeft", `${race.lapsLeft} ${race.lapsLeft === 1 ? "vuelta restante" : "vueltas restantes"}`);
            this.setText("raceGap", race.gap);
        }
    }

    drawMap(canvas, track, snapshot, rivals) {
        const context = canvas.getContext("2d"); context.clearRect(0, 0, 300, 220); context.fillStyle = "#0a2532"; context.fillRect(0, 0, 300, 220);
        context.strokeStyle = "#d2c28d"; context.lineWidth = 18; context.beginPath(); track.mapRoutePoints.forEach((p, i) => i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y)); context.closePath(); context.stroke();
        context.strokeStyle = "#c4d7de"; context.lineWidth = 2; context.stroke(); const px = 150 + snapshot.position.x * 0.68, py = 110 + snapshot.position.z * 0.68;
        context.fillStyle = "#ff765c";
        rivals.forEach((rival) => { if (rival.mesh.userData.disposed) return; const p = track.route.getPointAt(rival.t); context.beginPath(); context.arc(150 + p.x * 0.68, 110 + p.z * 0.68, 4, 0, Math.PI * 2); context.fill(); });
        context.save(); context.translate(px,py); context.rotate(Math.PI-(snapshot.heading || 0));
        context.beginPath(); context.moveTo(0,-12); context.lineTo(8,8); context.lineTo(0,5); context.lineTo(-8,8); context.closePath();
        context.fillStyle="#77efff"; context.fill(); context.strokeStyle="#092631"; context.lineWidth=2.5; context.stroke(); context.restore();
    }
}
