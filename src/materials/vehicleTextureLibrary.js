const textureCache = new Map();

export const VEHICLE_TEXTURE_SIZES = Object.freeze({ low: 128, medium: 256, high: 512 });
const sidewallGlyphs = {
    K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
};

function hasSidewallInscription(x, y, size) {
    const scale = Math.max(1, Math.round(size / 128));
    const text = "KUKIS";
    const width = text.length * 6 - 1;
    const originX = Math.floor((size - width * scale) / 2);
    for (const originY of [Math.floor(size * 0.065), Math.floor(size * 0.935) - 7 * scale]) {
        const localX = Math.floor((x - originX) / scale);
        const localY = Math.floor((y - originY) / scale);
        if (localX < 0 || localY < 0 || localY >= 7 || x < originX || y < originY) continue;
        const letterIndex = Math.floor(localX / 6);
        const column = localX % 6;
        if (letterIndex >= text.length || column >= 5) continue;
        if (sidewallGlyphs[text[letterIndex]][localY][column] === "1") return true;
    }
    return false;
}

function hash(x, y) {
    let value = Math.imul(x ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(y ^ 0xc2b2ae35, 0x27d4eb2f);
    value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
    return (value ^ (value >>> 15)) >>> 0;
}

function pixelData(size, kind, map) {
    const data = new Uint8Array(size * size * 4);
    const weaveCells = 32;
    const cellSize = size / weaveCells;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = (y * size + x) * 4;
            const grain = (hash(x, y) % 5) - 2;
            let red = 128, green = 128, blue = 255;

            if (kind === "paint") {
                const flake = hash(x, y) % 53 === 0;
                if (map === "albedo") {
                    red = green = blue = flake ? 255 : 252 + grain;
                } else if (map === "roughness") {
                    red = green = blue = flake ? 132 : 184 + grain;
                } else if (map === "metalness") {
                    red = green = blue = flake ? 255 : 198 + grain;
                } else {
                    const micro = Math.sin((x + y * 0.37) * Math.PI * 2 / 19);
                    red = 127 + micro * 2 + (flake ? 5 : 0);
                    green = 127 + Math.cos((y - x * 0.23) * Math.PI * 2 / 23) * 2;
                    blue = 255;
                }
            } else if (kind === "carbon") {
                const cellX = Math.floor(x / cellSize);
                const cellY = Math.floor(y / cellSize);
                const inCellX = (x % cellSize) / cellSize;
                const inCellY = (y % cellSize) / cellSize;
                const horizontal = (cellX + cellY) % 2 === 0;
                const ridge = horizontal ? inCellY : inCellX;
                const threadEdge = Math.min(ridge, 1 - ridge);
                const thread = threadEdge < 0.13;
                const value = (horizontal ? 34 : 25) + (thread ? 4 : 0) + grain / 2;

                if (map === "albedo") {
                    red = value;
                    green = value + 1;
                    blue = value + 3;
                } else if (map === "roughness") {
                    red = green = blue = (thread ? 122 : 148) + grain;
                } else if (map === "metalness") {
                    red = green = blue = 86 + (thread ? 8 : 0) + grain;
                } else {
                    const ridgeHeight = thread ? 1 : -1;
                    const acrossThread = (horizontal ? inCellY : inCellX) - 0.5;
                    red = 127 + acrossThread * ridgeHeight * 14;
                    green = 127 + (horizontal ? 4 : -4);
                    blue = 253;
                }
            } else if (kind === "rubber") {
                const sidewall = y < size * 0.2 || y > size * 0.8;
                const treadBand = !sidewall;
                const treadRow = Math.floor(y / (size / 18));
                const treadPhase = (x / (size / 28) + (treadRow % 2) * 0.5) % 1;
                const groove = treadBand && (treadPhase < 0.1 || Math.abs(treadPhase - 0.5) < 0.06);
                if (map === "albedo") {
                    const sideShade = sidewall ? 20 : 28;
                    red = green = blue = sidewall && hasSidewallInscription(x, y, size) ? 43 : sideShade + grain / 2;
                } else if (map === "roughness") {
                    red = green = blue = sidewall ? 226 + grain : groove ? 246 : 218 + grain;
                } else {
                    const relief = groove ? -13 : treadBand ? 6 : Math.sin(y * Math.PI * 2 / 31) * 2;
                    red = 127 + relief;
                    green = 127 + (groove ? -8 : 2);
                    blue = 252;
                }
            } else if (kind === "alloy") {
                const brushed = Math.sin(y * Math.PI * 2 / (size / 18));
                if (map === "metalness") {
                    red = green = blue = 232 + grain;
                } else if (map === "roughness") {
                    red = green = blue = 82 + brushed * 9 + grain;
                } else {
                    red = 127 + grain / 2;
                    green = 127 + brushed * 4;
                    blue = 253;
                }
            }

            data[index] = Math.max(0, Math.min(255, red));
            data[index + 1] = Math.max(0, Math.min(255, green));
            data[index + 2] = Math.max(0, Math.min(255, blue));
            data[index + 3] = 255;
        }
    }
    return data;
}

export function getVehicleTexture(THREE, kind, map, quality, trackTexture) {
    const level = VEHICLE_TEXTURE_SIZES[quality] ? quality : "medium";
    const key = `${kind}:${map}:${level}`;
    let texture = textureCache.get(key);
    if (!texture) {
        const size = VEHICLE_TEXTURE_SIZES[level];
        texture = new THREE.DataTexture(pixelData(size, kind, map), size, size, THREE.RGBAFormat);
        texture.colorSpace = map === "albedo" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = quality === "high" ? 8 : quality === "medium" ? 4 : 2;
        if (kind === "paint") texture.repeat.set(12, 12);
        if (kind === "carbon") texture.repeat.set(12, 12);
        if (kind === "rubber") texture.repeat.set(1, 1);
        if (kind === "alloy") texture.repeat.set(2, 2);
        texture.needsUpdate = true;
        textureCache.set(key, texture);
        trackTexture(texture);
    }
    return texture;
}

export function clearVehicleTextureCache() {
    textureCache.clear();
}
