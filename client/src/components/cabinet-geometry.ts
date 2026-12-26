import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, TorusGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The cabinet is illustrative. Counts and dimensions here are visual proportions.
export function buildCabinet(open: boolean) {
  const parts: BufferGeometry[] = [];
  const enamel = "#bcc4cb", rim = "#dbe0e5", metal = "#89949e", dark = "#232b34";
  const add = (geometry: BufferGeometry, color: string, x: number, y: number, z: number) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const c = new Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    // Bake gentle falloff into the enamel, keeping a single draw call.
    const pos = g.attributes.position;
    for (let i=0; i<pos.count; i++) {
      const light = .92 + (pos.getY(i)+y)*.105 - (pos.getX(i)+x)*.052 + (pos.getZ(i)+z)*.045;
      colors.set([c.r*light,c.g*light,c.b*light],i*3);
    }
    g.setAttribute("color", new Float32BufferAttribute(colors, 3));
    parts.push(g.translate(x,y,z));
  };
  const box = (x:number,y:number,z:number,w:number,h:number,d:number,c:string,angle=0,r=0) =>
    add((r ? new RoundedBoxGeometry(w,h,d,2,r) : new BoxGeometry(w,h,d)).rotateX(angle),c,x,y,z);
  const pin = (x:number,y:number,z:number,r:number,d:number,c:string,n=16) =>
    add(new CylinderGeometry(r,r,d,n).rotateX(Math.PI/2),c,x,y,z);
  const ring = (x:number,y:number,z:number,r:number,t:number,c:string) =>
    add(new TorusGeometry(r,t,5,48),c,x,y,z);

  // Folded sheet shell and recessed base.
  box(0,-1.685,0,1.66,.15,1.97,dark);
  box(0,-1.57,0,1.82,.12,2.1,metal);
  box(0,0,-1.01,1.8,3.2,.08,enamel);
  box(-.87,0,0,.065,3.2,2.04,enamel);
  for(const s of [-1,1]){
    box(s*.87,0,.976,.08,3.2,.14,rim);
    box(s*.87,0,-.96,.08,3.2,.11,metal);
    box(s*.87,1.57,0,.08,.08,2.04,rim);
  }
  if(!open){
    box(.87,0,0,.066,3.2,2.04,enamel);
    box(0,1.596,0,1.824,.08,2.106,rim,0,.018);
    for(const z of [-.89,.89]) for(const y of [-1.46,0,1.46]){
      add(new CylinderGeometry(.019,.019,.012,8).rotateZ(Math.PI/2),metal,.908,y,z);
    }
  } else {
    // Tube bank, porcelain sleeves and terminal straps.
    for(const y of [-1.18,-.86,-.54,-.22,.1,.42,.74,1.06,1.38]){
      for(let j=0;j<7;j++){
        const x=(j-3)*.226;
        pin(x,y,0,.039,1.82,"#505661");
        pin(x,y,.82,.065,.16,"#efe6d3");
        pin(x,y,.915,.058,.054,"#98653c",6);
        pin(x,y,.956,.024,.044,rim,6);
      }
      box(0,y,.94,1.44,.062,.025,"#bb8860");
    }
    for(const z of [-.83,.8]) box(0,0,z,1.69,3.06,.044,metal);
  }

  // Front fascia, instrument recess, steel switches, inclined louvres.
  if(!open){
    box(0,0,1.05,1.82,3.24,.095,enamel,0,.018);
    box(0,1.16,1.101,1.62,.65,.025,"#59636e");
    box(0,1.147,1.119,1.56,.589,.025,"#a3adb6");
    box(-.509,1.14,1.15,.427,.43,.06,"#141922",0,.018);
    for(let i=0;i<9;i++){
      const x=-.138+(i%5)*.198,y=i<5?1.27:1.04;
      pin(x,y,1.143,.057,.032,dark);
      pin(x,y,1.161,.049,.021,rim);
      ring(x,y,1.174,.038,.006,metal);
      pin(x,y,1.174,.031,.009,"#c4cbd0");
    }
    for(const x of [-.86,.86]) for(const y of [1.525,1.16,.79,-1.54]) pin(x,y,1.101,.019,.013,metal,6);
    box(0,-.405,1.104,1.493,1.998,.03,dark);
    for(let i=0;i<13;i++){
      const y=.53-i*.153;
      box(0,y,1.155,1.476,.023,.163,rim,.57);
      box(0,y-.046,1.219,1.476,.021,.022,enamel);
    }
    for(const s of [-1,1]) box(.779*s,-.41,1.145,.073,2.016,.12,enamel);
    box(0,-1.488,1.156,1.495,.216,.145,enamel,-.15);
  }

  // Rear impellers with concentric wire guards.
  for(const y of [-.79,.565]){
    pin(0,y,-1.058,.651,.044,"#111821",48);
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3;
      add(new RoundedBoxGeometry(.24,.49,.032,1,.014).rotateY(.34).rotateZ(angle+.38),
        "#58636e",-.342*Math.sin(angle),y+.342*Math.cos(angle),-1.144);
    }
    for(let i=0;i<12;i++) ring(0,y,-1.225,.17+.042*i,.009,"#2d3542");
    for(const a of [-.785,.785]) add(new BoxGeometry(.026,1.41,.03).rotateZ(a),dark,0,y,-1.237);
    pin(0,y,-1.24,.174,.11,dark);
    box(0,y,-1.303,.35,.35,.085,metal,0,.041);
    box(0,y,-1.354,.245,.242,.057,dark,0,.035);
  }
  for(const x of [-.6,-.2,.2,.6]) pin(x,1.405,-1.06,.073,.04,metal);
  const result = mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return result;
}
