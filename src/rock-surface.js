import {rockPlanesFor,rockTopAt} from './rock-shapes.js';

// Sample the visible top, including its world-space tangent, for both walking
// and rolling support. Side impacts still use the enclosing convex collider.
export function rockSurfaceAt(object,x,z){
  const c=Math.cos(object.rotation??0),s=Math.sin(object.rotation??0);
  const dx=x-object.x,dz=z-object.z,lx=(dx*c-dz*s)/object.rx,lz=(dx*s+dz*c)/object.rz;
  let bottom=-Infinity,top=Infinity,topPlane=null;
  for(const plane of rockPlanesFor(object)){
    const remaining=plane.constant-plane.x*lx-plane.z*lz;
    if(Math.abs(plane.y)<1e-8){if(remaining<0)return null;continue;}
    const height=remaining/plane.y;
    if(plane.y>0&&height<top){top=height;topPlane=plane;}
    else if(plane.y<0)bottom=Math.max(bottom,height);
  }
  if(top<bottom-1e-7||!topPlane)return null;
  const surface=rockTopAt(object,lx,lz);if(!surface)return null;
  const nx=surface.normal.x/object.rx,ny=surface.normal.y/object.ry,nz=surface.normal.z/object.rz,length=Math.hypot(nx,ny,nz);
  const worldX=(nx*c+nz*s)/length,worldY=ny/length,worldZ=(-nx*s+nz*c)/length;
  return {height:object.y+object.ry*.62+surface.height*object.ry,nx:worldX,ny:worldY,nz:worldZ,
    slopeX:-worldX/worldY,slopeZ:-worldZ/worldY,rock:true};
}
