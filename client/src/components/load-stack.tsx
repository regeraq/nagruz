import { Component, lazy, Suspense, useRef, useState, type ReactNode } from "react";
import { RotateCcw, RotateCw } from "lucide-react";

const CabinetScene = lazy(()=>import("./cabinet-scene"));
const poster = <img className="vk-poster" src="/cabinet.webp" alt="Нагрузочное устройство VoltKeeper"/>;

class ViewerBoundary extends Component<{ children: ReactNode }, { failed:boolean }> {
  state={failed:false};
  static getDerivedStateFromError(){ return {failed:true}; }
  render(){return this.state.failed ? poster : this.props.children;}
}

const views = [
  { label:"Корпус", angle:-.59 },
  { label:"Вентиляторы", angle:Math.PI-.44 },
  { label:"Внутри", angle:-.9 },
];

export function LoadStack({ interactive=false }: { interactive?: boolean }) {
  const [view,setView]=useState(0);
  const [angle,setAngle]=useState(views[0].angle);
  const drag = useRef<{x:number; angle:number} | null>(null);
  const [webgl] = useState(()=> {
    if (!interactive || typeof document==="undefined") return false;
    const gl=document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  });
  if(!webgl) return poster;

  return <ViewerBoundary>
    <div className="vk-viewer">
      <div className="vk-turntable" role="group" aria-label="Обзор устройства. Для поворота используйте стрелки" tabIndex={0}
        onKeyDown={e=>{
          if(e.key==="ArrowLeft" || e.key==="ArrowRight"){
            e.preventDefault(); setAngle(a=>a+(e.key==="ArrowLeft" ? -.36 : .36));
          }
        }}
        onPointerDown={e=>{
          drag.current={x:e.clientX,angle};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          if(drag.current) setAngle(drag.current.angle + (e.clientX-drag.current.x)*5/e.currentTarget.clientWidth);
        }}
        onLostPointerCapture={()=>drag.current=null}>
        <Suspense fallback={poster}><CabinetScene angle={angle} open={view===2}/></Suspense>
      </div>
      <div className="vk-angles">
        <button type="button" aria-label="Повернуть влево" onClick={()=>setAngle(a=>a-.5)}><RotateCcw size={16}/></button>
        {views.map((v,i)=><button type="button" key={v.label} aria-pressed={i===view}
          onClick={()=>{setView(i);setAngle(v.angle)}}>{v.label}</button>)}
        <button type="button" aria-label="Повернуть вправо" onClick={()=>setAngle(a=>a+.5)}><RotateCw size={16}/></button>
      </div>
    </div>
  </ViewerBoundary>;
}
