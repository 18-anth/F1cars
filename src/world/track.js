import { asphaltHeight } from "../physics/contact.js";
import { buildRacePace, WET_GRIP } from "../physics/roadDynamics.js";
import { ResourceScope } from "../core/resourceScope.js";
const geometryCache = new Map();

export function getTrackGeometryCache() { return geometryCache; }

export function createTrack({ THREE, renderer, scene, definition }) {
    const world = new THREE.Group();
    world.userData.trackId = definition.id;
    scene.add(world);
    const route = new THREE.CatmullRomCurve3(definition.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, "centripetal", 0.5);
    const TRACK_WIDTH = definition.width || 18;
    const TRACK_SAMPLE_COUNT = 720;
    route.arcLengthDivisions = TRACK_SAMPLE_COUNT;
    const length = route.getLength();
    const curvatureStep = 3 / length;

    function trackFrame(t) {
        const wrapped = ((t % 1) + 1) % 1;
        const p = route.getPointAt(wrapped);
        const tan = route.getTangentAt(wrapped);
        const normal = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
        const before = route.getTangentAt((wrapped - curvatureStep + 1) % 1);
        const after = route.getTangentAt((wrapped + curvatureStep) % 1);
        const headingChange = Math.atan2(before.z * after.x - before.x * after.z, before.x * after.x + before.z * after.z);
        const curvature = headingChange / (6 * Math.hypot(tan.x, tan.z));
        const bank = THREE.MathUtils.clamp(curvature * 6, -0.21, 0.21);
        return { p, tan, normal, bank, curvature };
    }

    function trackPoint(t, offset = 0, lift = 0.08) {
        const frame = trackFrame(t);
        frame.p.addScaledVector(frame.normal, offset);
        frame.p.y += lift + Math.tan(frame.bank) * offset;
        return frame.p;
    }

    let cached = geometryCache.get(definition.id);
    if (!cached) {
        const roadSamples = Array.from({ length: TRACK_SAMPLE_COUNT }, (_, i) => {
            const t = i / TRACK_SAMPLE_COUNT;
            const frame = trackFrame(t);
            return { t, x: frame.p.x, z: frame.p.z, baseY: frame.p.y + 0.025, normalX: frame.normal.x, normalZ: frame.normal.z,
                bank: frame.bank, curvature: frame.curvature, grade: Math.asin(frame.tan.y) };
        });
        const mapRoutePoints = Array.from({ length: 181 }, (_, i) => {
            const p = route.getPointAt(i / 180);
            return { x: 150 + p.x * 0.68, y: 110 + p.z * 0.68 };
        });
        const spacing = length / TRACK_SAMPLE_COUNT;
        cached = { roadSamples, mapRoutePoints, dryPace: buildRacePace(roadSamples, spacing, 1), wetPace: buildRacePace(roadSamples, spacing, WET_GRIP) };
        geometryCache.set(definition.id, cached);
    }
    const { roadSamples, mapRoutePoints } = cached;

    function cornerSpeed(t, wet) {
        const position = t * TRACK_SAMPLE_COUNT;
        const index = Math.floor(position) % TRACK_SAMPLE_COUNT;
        const speeds = wet ? cached.wetPace : cached.dryPace;
        return THREE.MathUtils.lerp(speeds[index], speeds[(index + 1) % TRACK_SAMPLE_COUNT], position % 1);
    }

    function getRoadDistance(position) {
        let best = Infinity;
        let sample = roadSamples[0];
        for (let i = 0; i < roadSamples.length; i++) {
            const q = roadSamples[i];
            const dx = q.x - position.x, dz = q.z - position.z, distance = dx * dx + dz * dz;
            if (distance < best) { best = distance; sample = q; }
        }
        const index = Math.round(sample.t * TRACK_SAMPLE_COUNT);
        let result, nearest = Infinity;
        for (const start of [index - 1, index]) {
            const a = roadSamples[(start + TRACK_SAMPLE_COUNT) % TRACK_SAMPLE_COUNT];
            const b = roadSamples[(start + 1) % TRACK_SAMPLE_COUNT];
            const dx = b.x-a.x, dz = b.z-a.z;
            const u = THREE.MathUtils.clamp(((position.x-a.x)*dx+(position.z-a.z)*dz)/(dx*dx+dz*dz),0,1);
            const rx = position.x-a.x-u*dx, rz = position.z-a.z-u*dz;
            const squared = rx*rx+rz*rz;
            if (squared >= nearest) continue;
            nearest = squared;
            const nx = THREE.MathUtils.lerp(a.normalX,b.normalX,u), nz = THREE.MathUtils.lerp(a.normalZ,b.normalZ,u);
            const offset = (rx*nx+rz*nz)/Math.hypot(nx,nz);
            const slope = THREE.MathUtils.lerp(Math.tan(a.bank),Math.tan(b.bank),u);
            result = {d: Math.sqrt(squared), t:(a.t+u/TRACK_SAMPLE_COUNT)%1, offset,
                y:THREE.MathUtils.lerp(a.baseY,b.baseY,u)+slope*offset};
        }
        return result;
    }

    function moveAlong(t, offset = 0) { return { p: trackPoint(t, offset, 0.03), tan: route.getTangentAt(((t % 1) + 1) % 1) }; }

    function noiseTexture(base = "#343b40", seed = 1, repeat = 1) {
        const size = 128, canvas = document.createElement("canvas"); canvas.width = canvas.height = size;
        const context = canvas.getContext("2d"), rgb = base.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16)), image = context.createImageData(size, size);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const hash=Math.sin(x*127.1+y*311.7+seed)*43758.5453;
            const n=.63+.32*(hash-Math.floor(hash))+.06*Math.cos(y*.21), i=(y*size+x)*4;
            image.data[i] = Math.min(255, rgb[0] * n); image.data[i + 1] = Math.min(255, rgb[1] * n); image.data[i + 2] = Math.min(255, rgb[2] * n); image.data[i + 3] = 255;
        }
        context.putImageData(image, 0, 0);
        const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(repeat, repeat); texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4); return texture;
    }

    const asphaltNoise = noiseTexture("#" + definition.palette.road.toString(16).padStart(6, "0"), 2, 1);
    const asphaltRoughness = noiseTexture("#777777", 12, 4);
    const roadMat = new THREE.MeshPhysicalMaterial({ map: asphaltNoise, roughnessMap: asphaltRoughness, bumpMap: asphaltNoise, bumpScale: 0.018, roughness: 0.72, metalness: 0.08, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.4 });
    const grassMat = new THREE.MeshStandardMaterial({ map: noiseTexture("#" + definition.palette.ground.toString(16).padStart(6, "0"), 5, 44), roughness: 1 });
    const groundY = Math.min(-3.6, ...roadSamples.map(s => s.baseY - Math.abs(Math.tan(s.bank)) * (TRACK_WIDTH / 2 + 2) - 0.5));
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1100), grassMat); terrain.userData.cameraIgnore = true; terrain.rotation.x = -Math.PI / 2; terrain.position.y = groundY; terrain.receiveShadow = true; world.add(terrain);

    function buildBand(side) {
        const vertices = [], uvs = [], indices = [];
        const edge = TRACK_WIDTH / 2;
        const offsets = [edge, edge + 2, edge + 6, edge + 13];
        for (let i = 0; i <= TRACK_SAMPLE_COUNT; i++) {
            const frame = trackFrame(i / TRACK_SAMPLE_COUNT);
            for (const distance of offsets) {
                const offset = side * distance;
                const p = frame.p.clone().addScaledVector(frame.normal, offset);
                const height = p.y + 0.025 + Math.tan(frame.bank) * offset;
                p.y = THREE.MathUtils.lerp(height, groundY, THREE.MathUtils.smoothstep(distance, edge + 2, edge + 13));
                vertices.push(p.x, p.y, p.z);
                uvs.push(p.x / 500, p.z / 500);
            }
            if (!i) continue;
            for (let j = 0; j < offsets.length - 1; j++) {
                const a = (i - 1) * offsets.length + j, b = a + offsets.length;
                if (side > 0) indices.push(a,a+1,b,a+1,b+1,b);
                else indices.push(a,b,a+1,a+1,b,b+1);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices); geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, grassMat);
        mesh.receiveShadow = true; world.add(mesh);
    }
    buildBand(-1); buildBand(1);

    const vertices = [], uvs = [], indices = [], roadSegments = 720;
    for (let i = 0; i <= roadSegments; i++) { const t = i / roadSegments, left = trackPoint(t, TRACK_WIDTH / 2, 0.025), right = trackPoint(t, -TRACK_WIDTH / 2, 0.025); vertices.push(left.x, left.y, left.z, right.x, right.y, right.z); uvs.push(t * 30, 0, t * 30, 1); if (i < roadSegments) { const k = i * 2; indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const roadGeometry = new THREE.BufferGeometry(); roadGeometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3)); roadGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); roadGeometry.setIndex(indices); roadGeometry.computeVertexNormals(); const roadMesh = new THREE.Mesh(roadGeometry, roadMat); roadMesh.receiveShadow = true; world.add(roadMesh);

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f5e9, emissive: 0x29251b, emissiveIntensity: 0.08, roughness: 0.68 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xffd34e, emissive: 0x614300, emissiveIntensity: 0.16, roughness: 0.62 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd93432, roughness: 0.75 });
    function ribbon(offset, width, material, lift, stripes = false) {
        const points = [], indices = [], colors = [];
        for (let i = 0; i < TRACK_SAMPLE_COUNT; i++) {
            const first = points.length / 3;
            for (const step of [i, i+1]) for (const edge of [1,-1]) {
                const p = trackPoint(step / TRACK_SAMPLE_COUNT, offset + edge * width / 2, lift);
                points.push(p.x,p.y,p.z);
                if (stripes) {
                    const color = (i >> 1) % 2 ? whiteMat.color : redMat.color;
                    colors.push(color.r,color.g,color.b);
                }
            }
            indices.push(first,first+2,first+1,first+1,first+2,first+3);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
        if (stripes) geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
        geometry.setIndex(indices); geometry.computeVertexNormals();
        world.add(new THREE.Mesh(geometry,material));
    }
    const curbMaterial = new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.83,bumpMap:asphaltNoise,bumpScale:.024});
    for (const side of [-1,1]) {
        ribbon(side*(TRACK_WIDTH/2-0.3),0.18,side<0?yellowMat:whiteMat,0.05);
        ribbon(side*(TRACK_WIDTH/2+0.32),0.64,curbMaterial,0.065,true);
    }

    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x7b8588, roughness: 0.78, metalness: 0.12, side: THREE.DoubleSide });
    function makeWall(offset) { const wallVertices = [], wallIndices = [], segments = 720; for (let i = 0; i <= segments; i++) { const t = i / segments, bottom = trackPoint(t, offset, 0.02), top = trackPoint(t, offset, 1.25); wallVertices.push(bottom.x, bottom.y, bottom.z, top.x, top.y, top.z); if (i < segments) { const k = i * 2; wallIndices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(wallVertices, 3)); geometry.setIndex(wallIndices); geometry.computeVertexNormals(); world.add(new THREE.Mesh(geometry, wallMaterial)); }
    const wallOffset = TRACK_WIDTH / 2 + 1.5;
    makeWall(wallOffset); makeWall(-wallOffset);

    const puddles = new THREE.Group(); puddles.userData.decorative = true; world.add(puddles); const puddleMaterial = new THREE.MeshPhysicalMaterial({ color: 0x66808b, transparent: true, opacity: 0.38, metalness: 0.35, roughness: 0.08, clearcoat: 0.8, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 32; i++) { const t = i / 32, frame = trackFrame(t), shape = new THREE.Shape(), length = 2.5 + (i % 5) * 0.7, width = 0.45 + (i % 4) * 0.22; for (let j = 0; j < 14; j++) { const a = j / 14 * Math.PI * 2, x = Math.cos(a) * length * 0.5, y = Math.sin(a) * width * 0.5; j ? shape.lineTo(x, y) : shape.moveTo(x, y); } shape.closePath(); const geometry = new THREE.ShapeGeometry(shape), positions = geometry.attributes.position; for (let j = 0; j < positions.count; j++) { const along = positions.getX(j), side = positions.getY(j); positions.setXYZ(j, frame.p.x + frame.tan.x * along + frame.normal.x * side, frame.p.y + frame.tan.y * along + Math.tan(frame.bank) * side + 0.045, frame.p.z + frame.tan.z * along + frame.normal.z * side); } puddles.add(new THREE.Mesh(geometry, puddleMaterial)); }
    puddles.visible = false;

    const fencePosts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 4.2, 0.14), new THREE.MeshStandardMaterial({ color: 0x718087, metalness: 0.55, roughness: 0.42 }), 160), fenceDummy = new THREE.Object3D();
    for (let i = 0; i < 160; i++) { const p = trackPoint(i / 160, TRACK_WIDTH / 2 + 1.8, 3.25); fenceDummy.position.copy(p); fenceDummy.rotation.y = Math.atan2(route.getTangentAt(i / 160).x, route.getTangentAt(i / 160).z); fenceDummy.updateMatrix(); fencePosts.setMatrixAt(i, fenceDummy.matrix); }
    world.add(fencePosts); const fenceMaterial = new THREE.MeshStandardMaterial({ color: 0xa9b4b6, metalness: 0.48, roughness: 0.35 });
    const wire = [];
    for(let i=0;i<640;i++) {
        for(const [a,b] of [[1.45,5.15],[5.15,1.45]]) {
            const p=trackPoint(i/640,TRACK_WIDTH/2+1.8,a), q=trackPoint((i+1)/640,TRACK_WIDTH/2+1.8,b);
            wire.push(p.x,p.y,p.z,q.x,q.y,q.z);
        }
    }
    const lattice=new THREE.BufferGeometry();
    lattice.setAttribute("position",new THREE.Float32BufferAttribute(wire,3));
    const meshFence=new THREE.LineSegments(lattice,new THREE.LineBasicMaterial({color:0x83908e,transparent:true,opacity:.35}));
    meshFence.userData.cameraIgnore=true; world.add(meshFence);
    for (const height of [1.5, 5.2]) { const points = []; for (let i = 0; i <= 100; i++) points.push(trackPoint(i / 100, TRACK_WIDTH / 2 + 1.8, height)); world.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 480, 0.045, 5, true), fenceMaterial)); }


    const standMat = new THREE.MeshStandardMaterial({ color: 0x5f6970, roughness: 0.9 });
    function grandstand(z) { const stand = new THREE.Group(); stand.userData.decorative = true; stand.position.set(0, groundY, z); world.add(stand); const base = new THREE.Mesh(new THREE.BoxGeometry(226, 3, 18), standMat); base.position.y = 1.5; base.castShadow = true; stand.add(base); for (let i = 0; i < 12; i++) { const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 15, 0.7), standMat); beam.position.set(-108 + i * 19, 5, 7); beam.rotation.x = -0.45; stand.add(beam); } const roof = new THREE.Mesh(new THREE.BoxGeometry(230, 0.8, 24), new THREE.MeshStandardMaterial({ color: 0x252d35, roughness: 0.55 })); roof.position.set(0, 12, 3); roof.rotation.x = -0.14; stand.add(roof); const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.28, 1.2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), 264), dummy = new THREE.Object3D(), colors = [0xc63632, 0xd9d5c8, 0x2879a7, 0xe4a832]; for (let row = 0, index = 0; row < 6; row++) for (let seat = 0; seat < 44; seat++, index++) { dummy.position.set(-106 + seat * 4.9, 0.25 + row * 1.4, -7 + row * 2.15); dummy.updateMatrix(); seats.setMatrixAt(index, dummy.matrix); seats.setColorAt(index, new THREE.Color(colors[(seat + row * 7) % colors.length])); } stand.add(seats); const backs=seats.clone(); backs.scale.y=1; backs.position.set(0,.36,.4); stand.add(backs); }
    definition.stands.forEach(grandstand);
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x51463a, roughness: 1 }), treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x243d32, roughness: 1 });
    const count = 320;
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4,0.6,6,6),treeTrunkMat,count);
    const foliage = new THREE.InstancedMesh(new THREE.ConeGeometry(3.4,9,8),treeLeafMat,count*2);
    const transform = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
        const angle = i * 2.39996, radius = 280 + (i*41 % 83);
        const x = Math.cos(angle)*radius, z = Math.sin(angle)*radius;
        const size = 0.8 + (i*17 % 13)/16;
        transform.scale.setScalar(size);
        transform.position.set(x,groundY+3*size,z);
        transform.updateMatrix(); trunks.setMatrixAt(i,transform.matrix);
        for (let tier=0;tier<2;tier++) {
            transform.position.y = groundY+(7+3*tier)*size;
            transform.scale.setScalar(size*(1-0.22*tier));
            transform.updateMatrix(); foliage.setMatrixAt(2*i+tier,transform.matrix);
        }
    }
    trunks.userData.cameraIgnore = foliage.userData.cameraIgnore = true;
    world.add(trunks,foliage);
    const fixtures = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({color:0x47515c});
    const lens = new THREE.MeshStandardMaterial({color:0xffefcc, emissive:0xffda99});
    const lamps = [];
    for(let i=0;i<16;i++){
        const t=i/16, base=trackPoint(t,TRACK_WIDTH/2+5);
        const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.23,10,8),steel);
        pole.position.copy(base); pole.position.y+=5;
        const head=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.42,0.9),lens);
        head.position.copy(pole.position); head.position.y+=5;
        fixtures.add(pole,head);
        if(i%4===0){
            const lamp=new THREE.PointLight(0xffdfaa,350,68,1.5);
            lamp.position.copy(head.position); fixtures.add(lamp); lamps.push(lamp);
        }
    }
    world.add(fixtures);
    function setNight(night){
        lens.emissiveIntensity=night?3:0;
        for(const lamp of lamps) lamp.visible=night;
    }

    const startStripe = new THREE.Group();
    const start = trackFrame(0);
    const tileWidth = TRACK_WIDTH / 24;
    const tileGeometry = new THREE.BoxGeometry(tileWidth, 0.035, 1.2);
    const darkTile = new THREE.MeshStandardMaterial({ color: 0x252d35 });
    for (let i = 0; i < 24; i++) {
        const tile = new THREE.Mesh(tileGeometry, i % 2 ? whiteMat : darkTile);
        tile.position.copy(trackPoint(0, (i + 0.5) * tileWidth - TRACK_WIDTH / 2, 0.095));
        tile.rotation.set(-Math.asin(start.tan.y), Math.atan2(start.tan.x, start.tan.z), -start.bank, "YXZ");
        startStripe.add(tile);
    }
    world.add(startStripe);

    const rainCount = 1800, rainPositions = new Float32Array(rainCount * 3); for (let i = 0; i < rainCount; i++) { rainPositions[i * 3] = (Math.random() - 0.5) * 100; rainPositions[i * 3 + 1] = Math.random() * 45; rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 100; }
    const rainGeometry = new THREE.BufferGeometry(); rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3)); const rain = new THREE.Points(rainGeometry, new THREE.PointsMaterial({ color: 0xe3f4ff, size: 0.2, transparent: true, opacity: 0.72 })); rain.visible = false; rain.activeCount = rainCount; rain.userData.cameraIgnore = true; scene.add(rain);

    const resources = new ResourceScope();
    resources.track(world).track(rain);
    let disposed = false;
    function dispose() {
        if (disposed) return;
        disposed = true;
        scene.remove(world);
        scene.remove(rain);
        resources.dispose();
        world.clear();
    }
    function heightAt(x,z,t) {
        const surface = asphaltHeight(vertices,x,z,t);
        if (surface !== undefined) return surface;
        const road = getRoadDistance({x,z});
        const distance = Math.abs(road.offset);
        return THREE.MathUtils.lerp(road.y,groundY,THREE.MathUtils.smoothstep(distance,TRACK_WIDTH/2+2,TRACK_WIDTH/2+13));
    }
    return { id: definition.id, definition, world, route, length, cornerSpeed, heightAt, roadSamples, mapRoutePoints, trackPoint, trackFrame, getRoadDistance, moveAlong, roadMat, puddles, rain, TRACK_WIDTH, wallOffset, setNight, dispose };
}
