import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Group, MathUtils, SRGBColorSpace } from "three";
import { buildCabinet } from "./cabinet-geometry";

export type Pose = { angle: number; open: boolean };

function Mark({ type, y, z }: { type: "plate" | "meter" | "warning"; y:number; z:number }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = type === "plate" ? 142 : 512;
    const c = canvas.getContext("2d")!;
    if (type === "meter") {
      c.fillStyle = "#1f2830";
      c.fillRect(0,0,512,512);
      c.font = "108px monospace";
      c.fillStyle = "#566068";
      for(let i=0;i<3;i++) c.fillText("8.8.8.",48,142+i*148);
    } else if (type === "plate") {
      c.fillStyle = "#e9edf0";
      c.fillRect(0,0,512,142);
      c.fillStyle = "#174eca";
      c.fillRect(0,0,18,142);
      c.fillStyle = "#202c39";
      c.font = "600 76px Arial";
      c.fillText("VoltKeeper",48,98);
    } else {
      c.beginPath(); c.moveTo(256,25); c.lineTo(500,460); c.lineTo(12,460); c.closePath();
      c.fillStyle="#ffbd28"; c.fill(); c.strokeStyle="#181819"; c.lineWidth=24; c.stroke();
      c.fillStyle="#15161b"; c.fill(new Path2D("M275 105L166 291H251L223 403L347 216H260Z"));
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [type]);
  useEffect(()=>()=>map.dispose(), [map]);
  return <mesh position={[type==="meter" ? -.509 : 0,y,z]}>
    <planeGeometry args={type==="plate" ? [.506,.14] : type==="meter" ? [.36,.36] : [.19,.19]}/>
    <meshBasicMaterial map={map} transparent toneMapped={false}/>
  </mesh>;
}

function Cabinet({ angle,open }: Pose) {
  const ref = useRef<Group>(null);
  const { size, invalidate } = useThree();
  const geometry = useMemo(()=>buildCabinet(open),[open]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const scale = Math.min(size.width/3.92,size.height/4.55);
  const reduce = useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
  const initial = useRef(reduce.matches ? angle : angle + .42);
  useEffect(()=>invalidate(),[angle,open,invalidate]);
  useFrame((_,dt)=>{
    const g=ref.current!;
    const diff=Math.atan2(Math.sin(angle-g.rotation.y),Math.cos(angle-g.rotation.y));
    const tilt=open ? .43 : .185;
    if (reduce.matches || (Math.abs(diff)<.001 && Math.abs(tilt-g.rotation.x)<.001)) {
      g.rotation.set(tilt,angle,0);
    } else {
      g.rotation.y+=diff*(1-Math.exp(-10*Math.min(dt,.06)));
      g.rotation.x=MathUtils.damp(g.rotation.x,tilt,10,Math.min(dt,.06));
      invalidate();
    }
  });
  return <group ref={ref} rotation={[.185,initial.current,0]} scale={scale}>
    <mesh geometry={geometry}><meshStandardMaterial vertexColors metalness={.22} roughness={.57}/></mesh>
    {!open && <>
      <Mark type="meter" y={1.14} z={1.183}/>
      <Mark type="plate" y={.705} z={1.102}/>
      <Mark type="warning" y={-1.482} z={1.248}/>
    </>}
  </group>;
}

export default function CabinetScene(props:Pose) {
  return <Canvas orthographic camera={{position:[0,0,900],near:1,far:2000}} frameloop="demand"
    gl={{alpha:true,antialias:true}} dpr={[1,1.75]}>
    <hemisphereLight args={["#f5f8ff","#b5bfd2",1.24]}/>
    <directionalLight position={[-4,6,5]} intensity={2.55}/>
    <directionalLight position={[4,3,-4]} color="#e8f1ff" intensity={1.6}/>
    <Cabinet {...props}/>
  </Canvas>;
}
