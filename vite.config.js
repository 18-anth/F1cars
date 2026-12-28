import { defineConfig } from "vite";
import { cpSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
    plugins: [{
        name: "copy-audio-assets",
        closeBundle() {
            cpSync(
                resolve("assets", "audio"),
                resolve("dist", "assets", "audio"),
                {
                    recursive: true,
                    filter: (source) => !source.endsWith(".dat"),
                },
            );
        },
    }],
});
