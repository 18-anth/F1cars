import { createPlayerCar, createRivalCar } from "./car.js";
import { getVehicleDefinition } from "../data/vehicleCatalog.js";

const VEHICLE_ROLES = new Set(["player", "rival", "preview"]);

export function createVehicle({ role = "player", vehicleId, ...options }) {
    if (!VEHICLE_ROLES.has(role)) throw new RangeError(`Unknown vehicle role "${role}".`);
    const id = vehicleId || (role === "player" ? "sport" : "gtr");
    const definition = getVehicleDefinition(id);
    const constructionOptions = {
        ...options,
        type: definition.id,
        color: options.color ?? definition.color,
    };

    // Preview vehicles use the rival visual root, without player-only cockpit
    // construction. This keeps the factory usable by the future garage preview.
    if (role === "player") return createPlayerCar(constructionOptions);
    return createRivalCar(constructionOptions);
}

export function createPlayerVehicle(options) {
    return createVehicle({ ...options, role: "player" });
}

export function createRivalVehicle(options) {
    return createVehicle({ ...options, role: "rival" });
}
