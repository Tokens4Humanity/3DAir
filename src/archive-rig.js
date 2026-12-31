import {Group,CircleGeometry,Mesh,MeshStandardMaterial,DoubleSide} from 'three'
import {fittings} from './aircraft-files.js'
import {SurfaceRig} from './rig.js'
import {fitUndercarriage} from './landing-gear.js'

// The old conversions lost their animation tables, but some retain
// individual panels and rotors. The offline fit is in rest-pose aircraft
// coordinates. Keep the original world matrices, including mirrored sides.
function archiveMotions(scene,parser,key){
 const fit=fittings[key]
 if(!fit)return
 const nodes=parser.json.nodes
 if(nodes.length!==fit.count||Object.entries(fit.parts).some(([i,[,name]])=>(nodes[i].name||'')!==name))return
 const groups=fit.motions.map((m,i)=>{
  const g=new Group()
  g.name='3Dair '+m.c+' '+i
  g.userData.m=[i]
  return g
 })
 const targets=[]
 scene.updateMatrixWorld(true)
 scene.traverse(n=>{
  if(!n.isMesh)return
  // Multi-material nodes have an extra primitive level in GLTFLoader.
  let obj=n,id
  while(obj&&id==null){
   id=parser.associations.get(obj)?.nodes
   obj=obj.parent
  }
  const part=fit.parts[id]
  if(part)targets.push([n,groups[part[0]],n.matrixWorld.clone(),part[1]])
 })
 if(new Set(targets.map(([,g])=>g)).size!==groups.length)return
 for(const [mesh,group,rest,name] of targets){
  // Some casings are parented to the rotating spinner in the source.
  // Leave their mounting frame in its original place.
  if(mesh.children.length){
   const mount=new Group()
   mount.matrixAutoUpdate=false
   mount.matrix.copy(mesh.matrix)
   mesh.parent.add(mount)
   mount.add(...mesh.children.slice())
  }
  // The second A350 fan disk represents a high-RPM blur. Keep it as
  // a compressor backing so it does not cover the individual blades.
  if(key==='a359'&&name.startsWith('fan2_eng'))rest.elements[14]+=.29
  if(/^(a359|b788|q400)$/.test(key)&&fit.motions[group.userData.m[0]].t==='s'){
   // These rotors share the painted fuselage material. Give the
   // unpainted view its own metal finish without tinting the body.
   mesh.material=mesh.material.clone()
   mesh.material.userData.fanPart=true
   mesh.material.color.set(name.startsWith('fan2_eng')?0x101923:key==='q400'?0x262b34:0x354153)
   mesh.material.metalness=.54
   mesh.material.roughness=.38
  }
  group.add(mesh)
  mesh.matrixAutoUpdate=false
  mesh.matrix.copy(rest)
  mesh.matrixWorldNeedsUpdate=true
 }
 if(key==='cs100'||key==='cs300'){
  const backing=new MeshStandardMaterial({color:0x0b121a,roughness:.92,side:DoubleSide})
  const disk=new CircleGeometry(key==='cs100'?.961:1.027,64)
  for(const {p} of fit.motions){
   const n=new Mesh(disk,backing)
   n.name='Compressor shadow'
   n.position.fromArray(p);n.position.z+=.105
   scene.add(n)
  }
 }
 scene.add(...groups)
 return fit.motions
}

// The An-225 was exported with both the one-piece closed door and the
// two opening leaves at every station. Use only the leaves. Move the
// original struts, hubs and 32 tyres into their own sponson/nose wells.
function antonovGear(scene,parser,meta){
 if(parser.json.nodes.length!==314)return
 const meshes=new Map(),assignments=[]
 scene.updateMatrixWorld(true)
 scene.traverse(n=>{
  const id=parser.associations.get(n)?.nodes
  if(n.isMesh&&id!=null)meshes.set(parser.json.nodes[id].name,n)
 })
 const mid=.07337
 for(const [side,s] of [['L',-1],['R',1]]){
  for(let i=0;i<=7;i++){
   const prefix=side+(i?'-MG-'+i:'-NG')+'-'
   const legs=['IS-Tyre','OS-Tyre','IS-Hub','OS-Hub','Strut'].map(name=>meshes.get(prefix+name))
   const covers=(i?['LDoor','UDoor']:['IS-Door','OS-Door']).map(name=>meshes.get(prefix+name))
   const closed=meshes.get(prefix+'CDoor')
   if(!closed||![...legs,...covers].every(Boolean))return
   assignments.push({s,i,legs,covers,closed,prefix})
  }
 }
 for(const {s,i,legs,covers,closed,prefix} of assignments){
  closed.visible=false
  const mount=(parts,motion,internal=false)=>{
   const group=new Group()
   group.name=prefix+(internal?'gear':'door')
   group.userData={internal,m:[meta.motions.length]}
   if(internal)group.userData.station=prefix.slice(0,-1)
   meta.motions.push({c:'gear',...motion})
   scene.add(group)
   for(const n of parts)group.attach(n)
  }
  // Estimate the path from the exterior openings. Each of the seven
  // paired main axles rises independently on its own side of the hull.
  mount(legs,{t:'t',a:i?[0,1,0]:[0,2.52,-1.13],
   ip:[0,i?2.54:2.762,.18,i?2.54:2.762,.83,0,1,0]},true)
  const hinge=(n,p,a,angle)=>mount([n],{t:'r',p,a,ip:[0,0,.17,angle,1,angle]})
  if(i){
   hinge(covers[0],[mid+s*2.046,-3.238,0],[0,0,1],-s*101)
   hinge(covers[1],[mid+s*3.842,-1.944,0],[0,0,1],s*46)
  }else{
   hinge(covers[0],[mid,-2.503,-18.69],[0,-.08,1],-s*92)
   hinge(covers[1],[mid+s*1.937,-2.21,-18.69],[-s*.056,-.076,1],s*75)
  }
 }
 meta.gearFloor=-4.7
 meta.estimatedTravel=true
}

export function archiveRig(scene,parser,key,kit){
 const motions=archiveMotions(scene,parser,key)??[]
 const meta={airframe:key,archive:true,motions:[...motions]}
 if(key==='an225')antonovGear(scene,parser,meta)
 if(kit)fitUndercarriage(scene,parser,meta,kit)
 if(meta.motions.length)return new SurfaceRig(scene,meta)
}
