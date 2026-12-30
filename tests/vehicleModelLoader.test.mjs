import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { loadVehicleModel } from "../src/entities/vehicleModelLoader.js";

test("vehicle model loader parses OBJ geometry and its sibling MTL", async (t) => {
    const server = createServer((request, response) => {
        if (request.url === "/models/car.obj") {
            response.writeHead(200, { "content-type": "text/plain" });
            response.end([
                "mtllib car.mtl",
                "o body",
                "v 0 0 0",
                "v 1 0 0",
                "v 0 1 0",
                "usemtl paint",
                "f 1 2 3",
            ].join("\n"));
            return;
        }
        if (request.url === "/models/car.mtl") {
            response.writeHead(200, { "content-type": "text/plain" });
            response.end("newmtl paint\nKd 1 0 0");
            return;
        }
        response.writeHead(404);
        response.end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());

    const { port } = server.address();
    const { model, scene } = await loadVehicleModel({
        modelUrl: `http://127.0.0.1:${port}/models/car.obj`,
        decoderPath: "/draco/",
    });
    const body = model.getObjectByName("body");

    assert.equal(model, scene);
    assert.ok(body?.isMesh);
    assert.equal(body.material.name, "paint");
    assert.equal(body.material.color.getHex(), 0xff0000);
});

test("vehicle model loader accepts OBJ assets without an MTL library", async (t) => {
    const server = createServer((request, response) => {
        response.writeHead(request.url === "/models/plain.obj" ? 200 : 404, {
            "content-type": "text/plain",
        });
        response.end([
            "o plain",
            "v 0 0 0",
            "v 1 0 0",
            "v 0 1 0",
            "f 1 2 3",
        ].join("\n"));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());

    const { port } = server.address();
    const { model } = await loadVehicleModel({
        modelUrl: `http://127.0.0.1:${port}/models/plain.obj`,
        decoderPath: "/draco/",
    });

    assert.ok(model.getObjectByName("plain")?.isMesh);
});
