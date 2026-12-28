// Longitudinal sections: distance from centre, shoulder half-width and bonnet/deck height.
const profiles = {
    sport: {body:[[-2.27,.76,.62],[-1.96,.98,.81],[-1.4,1.08,1.01],[-.6,.97,.94],[.48,.97,.97],[1.46,1.1,1.05],[2.24,.94,.89]],glass:[[-.88,.83,.92],[-.14,.68,1.42],[.58,.66,1.44],[1.52,.87,1.01]]},
    corolla: { body:[[-2.15,.76,.71],[-1.85,.94,.89],[-1.34,.98,.99],[-.72,.98,1.02],[.85,1,1.01],[1.73,.98,.99],[2.06,.88,.89]], glass:[[-.98,.88,1.00],[-.38,.74,1.55],[.9,.75,1.59],[1.58,.72,1.49],[1.94,.84,1.01]] },
    gtr: { body:[[-2.38,.88,.72],[-2.04,1.04,.94],[-1.37,1.09,1.02],[-.65,1.01,1.04],[.72,1.03,1.03],[1.42,1.12,1.10],[2.26,1.01,.95]], glass:[[-1.02,.91,1.02],[-.29,.74,1.49],[.58,.73,1.51],[1.41,.91,1.09]] },
    supra: { body:[[-2.24,.65,.62],[-1.96,.95,.78],[-1.42,1.05,.98],[-.55,.92,.90],[.43,.92,.94],[1.39,1.13,1.09],[1.97,.98,1.06],[2.14,.84,1.09]], glass:[[-.66,.82,.89],[.01,.65,1.43],[.54,.64,1.47],[.97,.70,1.39],[1.61,.85,1.05]] }
};

export function buildRoadCar(T, group, type, materials, brakes) {
    const profile = profiles[type];
    if (!profile) return false;
    const { paint, carbon } = materials;
    const trim = new T.MeshStandardMaterial({color:0x202328,roughness:.52});
    const glass = new T.MeshPhysicalMaterial({
        color:0x233642,
        metalness:.08,
        roughness:.13,
        clearcoat:1,
        clearcoatRoughness:.08,
        transparent:true,
        opacity:.66,
        depthWrite:false,
    });
    const red = new T.MeshStandardMaterial({color:0xac1218,emissive:0xa20b0f});
    const white = new T.MeshStandardMaterial({color:0xecf7ff,emissive:0xbbdeff});
    brakes.push(red);
    function mesh(geometry, material, x=0,y=0,z=0) {
        const part=new T.Mesh(geometry,material); part.position.set(x,y,z);
        part.castShadow=true; part.receiveShadow=true; group.add(part); return part;
    }
    function box(x,y,z,w,h,d,material) {return mesh(new T.BoxGeometry(w,h,d),material,x,y,z);}
    function shell(rings, materials, panelMaterial) {
        const vertices=[], indices=[], uvs=[], geo=new T.BufferGeometry(), n=rings[0].length;
        const tileLength = 1.1;
        const centers = rings.map(ring => ring.reduce((center, point) => {
            center.x += point[0] / n; center.y += point[1] / n; center.z += point[2] / n; return center;
        }, new T.Vector3()));
        const longitudinal = [0];
        for (let j = 1; j < rings.length; j++) longitudinal.push(longitudinal[j - 1] + centers[j].distanceTo(centers[j - 1]));
        const perimeters = rings.map(ring => ring.reduce((length, point, k) => {
            const next = ring[(k + 1) % n];
            return length + Math.hypot(next[0] - point[0], next[1] - point[1], next[2] - point[2]);
        }, 0));
        const meanPerimeter = perimeters.reduce((sum, perimeter) => sum + perimeter, 0) / perimeters.length;
        const perimeterRepeats = Math.max(1, Math.round(meanPerimeter / tileLength));
        const ringV = rings.map((ring, j) => {
            let distance = 0;
            return ring.map((point, k) => {
                if (k > 0) {
                    const previous = ring[k - 1];
                    distance += Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]);
                }
                return distance / perimeters[j] * perimeterRepeats;
            });
        });
        function face(points, material, faceUvs) {
            const first=vertices.length/3, start=indices.length;
            for(let i=0;i<points.length;i++) {
                vertices.push(...points[i]);
                uvs.push(...faceUvs[i]);
            }
            for(let k=1;k<points.length-1;k++) indices.push(first,first+k,first+k+1);
            const previous=geo.groups.at(-1);
            if(previous?.materialIndex===material) previous.count+=indices.length-start;
            else geo.addGroup(start,indices.length-start,material);
        }
        for(let j=1;j<rings.length;j++) for(let k=0;k<n;k++) {
            const next=(k+1)%n;
            const nextV = next === 0 ? perimeterRepeats : ringV[j][next];
            const previousNextV = next === 0 ? perimeterRepeats : ringV[j - 1][next];
            face([rings[j-1][k],rings[j][k],rings[j][next],rings[j-1][next]],panelMaterial(j,k),[
                [longitudinal[j - 1] / tileLength,ringV[j - 1][k]],
                [longitudinal[j] / tileLength,ringV[j][k]],
                [longitudinal[j] / tileLength,nextV],
                [longitudinal[j - 1] / tileLength,previousNextV]
            ]);
        }
        face(rings[0],0,rings[0].map(([x,y])=>[x/tileLength,y/tileLength]));
        face([...rings.at(-1)].reverse(),0,[...rings.at(-1)].reverse().map(([x,y])=>[x/tileLength,y/tileLength]));
        geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
        geo.setIndex(indices);geo.computeVertexNormals();
        return mesh(geo,materials);
    }
    const sections=profile.body;
    const front=sections[0][0], rear=sections.at(-1)[0];
    const cuts=new Set(sections.map(s=>s[0]));
    for(const axle of [-1.46,1.46]) for(let i=0;i<=16;i++) cuts.add(axle+.46*Math.cos(Math.PI*i/16));
    shell([...cuts].sort((a,b)=>a-b).map(z=>{
        const j=sections.findIndex(s=>s[0]>=z), b=sections[j], a=sections[Math.max(0,j-1)];
        const u=(z-a[0])/(b[0]-a[0]||1), w=a[1]+u*(b[1]-a[1]), h=a[2]+u*(b[2]-a[2]);
        const dz=Math.abs(Math.abs(z)-1.46);
        const sill=dz<=.46?.44+Math.sqrt(Math.max(0,.46**2-dz**2)):.28;
        return [[-w*.95,sill,z],[-w,h-.07,z],[-w*.8,h,z],[0,h+.025,z],[w*.8,h,z],[w,h-.07,z],[w*.95,sill,z]];
    }),[paint],()=>0);
    shell(profile.glass.map(([z,w,h])=>[[-.87,.88,z],[-w,h-.06,z],[-w*.86,h,z],[w*.86,h,z],[w,h-.06,z],[.87,.88,z]]),
        [glass,paint],(j,k)=>k===2 && j>1 && j<profile.glass.length-1?1:0);
    box(0,.43,front-.015,1.13,.23,.07,trim);
    for(let slat=0;slat<5;slat++) box(0,.345+slat*.042,front-.055,1.08,.014,.018,paint);
    for(const side of [-1,1]){
        box(side*.96,1.09,-.43,.22,.115,.24,paint);
        box(side*.976,.88,.24,.035,.035,.17,trim);
        box(side*.86,.30,0,.16,.11,1.85,carbon);
        const lamp=box(side*.64,.69,front,.41,.073,.10,white);lamp.rotation.z=side*.12;
        if(type==='gtr'){
            for(const x of [.52,.83]) mesh(new T.TorusGeometry(x>.7?.119:.095,.032,8,24),red,side*x,.76,rear+.025);
            box(side*.66,1.08,rear-.26,.08,.28,.16,trim);
        } else {
            box(side*.64,.81,rear,.39,.08,.09,red).rotation.z=side*(type==='supra'?.18:-.12);
            box(side*.82,.79,rear-.09,.08,.075,.26,red);
        }
        mesh(new T.CylinderGeometry(.079,.079,.15,16),trim,side*.69,.33,rear).rotation.x=Math.PI/2;
    }
    if(type==='gtr') box(0,1.24,rear-.22,2.02,.075,.29,carbon);
    if(type==='corolla') box(0,1.51,1.60,1.49,.075,.25,carbon);
    return true;
}
