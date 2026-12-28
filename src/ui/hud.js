const $ = (id) => document.getElementById(id);

export class Hud {
    constructor() { this.toastTimer = 0; this.lastUiUpdate = 0; }

    bindQuality(onChange) { $("quality").addEventListener("change", (event) => onChange(event.target.value)); }
    bindTrack(onChange) { $("trackSelect").addEventListener("change", (event) => onChange(event.target.value)); }
    bind(id, event, handler) { $(id).addEventListener(event, handler); }
    value(id) { return $(id).value; }
    setValue(id, value) { $(id).value = value; }
    setText(id, text) { $(id).textContent = text; }
    showMenu(visible) { $("menu").style.display = visible ? "grid" : "none"; }
    showRaceOver(visible) { $("raceOver").style.display = visible ? "grid" : "none"; }
    showRaceControls(visible) { $("raceStatus").hidden = !visible; $("pauseRace").hidden = !visible; }
    setPaused(paused) { $("pauseRace").textContent = paused ? "CONTINUAR" : "PAUSAR"; $("pauseOverlay").hidden = !paused; }
    setRaceResult(title, message) { this.setText("raceResultTitle", title); this.setText("raceResultMessage", message); }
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
