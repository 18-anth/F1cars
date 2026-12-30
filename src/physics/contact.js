// Height of the rendered asphalt triangle beneath (x,z). The centreline hint
// limits the search to the few sections around this vehicle.
export function asphaltHeight(vertices, x, z, t) {
    const count = vertices.length / 6 - 1;
    const centre = Math.floor(t * count);
    for (let step = 0; step <= 24; step++) {
        const delta = step % 2 ? -(step+1)/2 : step/2;
        const a = ((centre + delta + count) % count)*6;
        for (const [i,j,k] of [[a,a+6,a+3],[a+3,a+6,a+9]]) {
            const dx=x-vertices[i], dz=z-vertices[i+2];
            const ux=vertices[j]-vertices[i], uz=vertices[j+2]-vertices[i+2];
            const vx=vertices[k]-vertices[i], vz=vertices[k+2]-vertices[i+2];
            const det=ux*vz-uz*vx, u=(dx*vz-dz*vx)/det, v=(ux*dz-uz*dx)/det;
            if (u>=-1e-7 && v>=-1e-7 && u+v<=1.0000001) {
                return vertices[i+1]+u*(vertices[j+1]-vertices[i+1])+v*(vertices[k+1]-vertices[i+1]);
            }
        }
    }
}

export function groundVehicle(root,wheels,track,t,yaw,modelSign) {
    if (wheels.length === 0) {
        root.rotation.set(0,yaw,0,"YXZ");
        root.position.y=track.heightAt(root.position.x,root.position.z,t);
        root.updateMatrix();
        return;
    }
    const c=Math.cos(yaw), s=Math.sin(yaw);
    let height=0, across=0, along=0;
    for (const wheel of wheels) {
        const x=wheel.position.x*modelSign, z=wheel.position.z*modelSign;
        const y=track.heightAt(root.position.x+c*x+s*z,root.position.z-s*x+c*z,t);
        wheel.userData.contactY=y;
        height+=y/4; across+=y/(4*x); along+=y/(4*z);
    }
    root.rotation.set(-Math.atan(along),yaw,Math.atan(across/Math.hypot(1,along)),"YXZ");
    root.position.y=height;
    root.updateMatrix();
    const m=root.matrix.elements;
    for (const wheel of wheels) {
        const x=wheel.position.x*modelSign,z=wheel.position.z*modelSign;
        // Locate the bottom of the tyre after pitching and rolling the chassis.
        const px=m[0]*x+m[8]*z+root.position.x, pz=m[2]*x+m[10]*z+root.position.z;
        const residual=track.heightAt(px,pz,t)-(height+m[1]*x+m[9]*z);
        wheel.position.y=.43+residual*m[5];
    }
}

// Minimum separating translation for two oriented car footprints.
export function carContact(dx,dz,a,b) {
    if (dx*dx+dz*dz>30) return null;
    const axes=[a,b].flatMap(y=>[[Math.cos(y),-Math.sin(y)],[Math.sin(y),Math.cos(y)]]);
    let best=null;
    for (const [x,z] of axes) {
        const radii=axes.reduce((sum,[ax,az],i)=>sum+Math.abs(x*ax+z*az)*(i%2?2.32:1.08),0);
        const d=dx*x+dz*z, depth=radii-Math.abs(d);
        if(depth<=0) return null;
        if(!best || depth<best.depth) best={x:x*(Math.sign(d)||1),z:z*(Math.sign(d)||1),depth};
    }
    return best;
}
