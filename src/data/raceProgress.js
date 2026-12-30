export const TOTAL_LAPS = 3;
const PLAYER_GRID_GAP = 3;
const GRID_ROW_SPACING = 6;

export function getPlayerStartingT(trackLength) {
    return 1 - PLAYER_GRID_GAP / trackLength;
}

export function getStartingGridSlot(index, trackLength) {
    const row = Math.floor(index / 2) + 1;
    return {
        t: 1 - (PLAYER_GRID_GAP + row * GRID_ROW_SPACING) / trackLength,
        offset: index % 2 === 0 ? -3 : 3,
    };
}

export function crossedFinishLine(previousT, currentT, forwardSpeed) {
    return forwardSpeed > 5 && currentT < previousT - 0.55;
}

function progress(racer) {
    return racer.lap - 1 + racer.t;
}

export function getRaceStandings(player, rivals) {
    return [
        { isPlayer: true, vehicleId: player.vehicleId, progress: progress(player) },
        ...rivals
            .filter((rival) => !rival.disposed)
            .map((rival) => ({ isPlayer: false, vehicleId: rival.vehicleId, progress: progress(rival) })),
    ].sort((left, right) => right.progress - left.progress);
}

export function getRaceGapText(standings) {
    const position = standings.findIndex((racer) => racer.isPlayer);
    if (position < 0 || standings.length < 2) return "";
    const other = standings[position === 0 ? 1 : position - 1];
    const gap = Math.abs(standings[position].progress - other.progress);
    if (gap < 0.05) return "A la par";
    return position === 0
        ? `Ventaja de ${gap.toFixed(1)} vueltas`
        : `A ${gap.toFixed(1)} vueltas del P${position}`;
}

export function allRivalsFinished(rivals) {
    const activeRivals = rivals.filter((rival) => !rival.disposed);
    return activeRivals.length > 0 && activeRivals.every((rival) => rival.finished);
}
