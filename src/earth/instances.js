import {BoxGeometry,InstancedBufferAttribute,InstancedMesh,ShaderMaterial,Vector3} from 'three'

// Matrices are in metres relative to one tile. The service transfers
// packed placements and colours instead of creating an object per tree.
export function instances({count,matrices,colors,transform},geometry,material){
 if(!count)return {count:0,bytes:0,dispose(){}}
 const mesh=new InstancedMesh(geometry,material,count)
 mesh.instanceMatrix.array=matrices
 mesh.instanceColor=new InstancedBufferAttribute(colors,3,true)
 mesh.matrix.fromArray(transform)
 mesh.matrixAutoUpdate=false
 mesh.frustumCulled=false
 const bytes=2*(matrices.byteLength+colors.byteLength)
 return {mesh,bytes,count,dispose(){mesh.removeFromParent();mesh.dispose()}}
}

export class Freight{
 constructor(){
  this.geometry=new BoxGeometry()
  this.material=new ShaderMaterial({
   uniforms:{logFar:{value:1},sunEye:{value:new Vector3()}},toneMapped:false,
   vertexShader:`
    varying vec3 eye,paint,local;
    void main(){
     paint=instanceColor;
     local=position;
     eye=(modelViewMatrix*instanceMatrix*vec4(position,1.)).xyz;
     gl_Position=projectionMatrix*vec4(eye,1.);
    }`,
   fragmentShader:`
    varying vec3 eye,paint,local;
    uniform vec3 sunEye;
    uniform float logFar;
    void main(){
     vec3 normal=normalize(cross(dFdx(eye),dFdy(eye)));
     float sun=max(.0,dot(normal,sunEye));
     float edge=1.-smoothstep(.455,.5,abs(local.y));
     float seam=cos(local.x*243.)*(1.-smoothstep(.004,.02,fwidth(local.x)));
     vec3 rgb=paint*(.53+.57*sun)*(.92+.08*edge+.075*seam);
     gl_FragDepth=log2(1.-eye.z)/logFar;
     gl_FragColor=vec4(rgb,0.);
    }`
  })
 }
 make(data){return instances(data,this.geometry,this.material)}
 dispose(){this.geometry.dispose();this.material.dispose()}
}
