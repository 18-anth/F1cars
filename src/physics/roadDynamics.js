export const GRAVITY = 9.81;
export const WET_GRIP = 0.72;

// Speeds are in m/s. Work backwards from each bend so braking starts on approach.
export function buildRacePace(samples, spacing, grip) {
    const speeds = samples.map(({ curvature, bank }) => {
        const lateral = GRAVITY * (grip * Math.cos(bank) + Math.sign(curvature) * Math.sin(bank));
        return Math.min(66, Math.sqrt(lateral / Math.max(0.0001, Math.abs(curvature))));
    });
    // A second pass carries the braking zone across the finish line.
    for (let i = speeds.length * 2 - 1; i >= 0; i--) {
        const index = i % speeds.length;
        const next = speeds[(index + 1) % speeds.length];
        const deceleration = GRAVITY * (0.8 * grip + Math.sin(samples[index].grade));
        speeds[index] = Math.min(speeds[index], Math.sqrt(next * next + 2 * deceleration * spacing));
    }
    return speeds;
}
