export function createVehicleModelRequestController({
    getVehicleId,
    applyModel,
    isAlive = () => true,
    onApplied = () => {},
    onError = () => {},
}) {
    let generation = 0;
    let destroyed = false;

    function isCurrent(requestGeneration, vehicleId) {
        if (destroyed || requestGeneration !== generation) return false;
        try {
            return isAlive() && getVehicleId() === vehicleId;
        } catch {
            return false;
        }
    }

    async function request(vehicleId, loadPromise) {
        const requestGeneration = ++generation;

        try {
            const loaded = await loadPromise;
            if (!isCurrent(requestGeneration, vehicleId)) {
                loaded.release();
                return false;
            }
            try {
                applyModel(loaded.asset.model, loaded.modelConfig, loaded, vehicleId);
                onApplied(vehicleId);
            } catch (error) {
                loaded.release();
                throw error;
            }
            return true;
        } catch (error) {
            if (!isCurrent(requestGeneration, vehicleId)) return false;
            try {
                onError(error, vehicleId);
            } catch {
                // The original load error must remain contained even if reporting fails.
            }
            return false;
        }
    }

    function invalidate() {
        generation++;
    }

    function destroy() {
        destroyed = true;
        generation++;
    }

    return { request, invalidate, destroy };
}
