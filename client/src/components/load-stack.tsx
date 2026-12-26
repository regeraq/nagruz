import { useEffect, useId, useRef } from "react";

// One fin per regulation stage. This is a diagram, never a product photo.
export function LoadStack({ stages = 12 }: { stages?: number }) {
  const id = useId();
  const url = (key: string) => "url(#" + id + key + ")";
  const pitch = Math.min(20, 200 / stages);
  const height = pitch * stages;
  const surface = useRef<SVGSVGElement>(null);
  const plane = "matrix(.94 .36 -.72 .47 320 158)";
  useEffect(() => {
    const svg = surface.current;
    if (!svg) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const plate = svg.querySelector("defs rect")!;
    const grille = svg.querySelector("[data-grille]")!;
    const fins = svg.querySelectorAll<SVGGElement>("[data-fin]");
    const top = svg.querySelector("[data-lid]")!;
    const interactive = !!svg.closest(".vk-visual");
    let frame = 0;
    let x = 0, y = 0, targetX = 0, targetY = 0;
    let start = 0, previous = 0;

    // Orthographic projection of equal square fins rotated about the vertical
    // axis. The distance between planes follows the camera elevation.
    function draw(time: number) {
      frame = 0;
      if (!start) start = time;
      const t = reduced.matches ? 1 : Math.min(1, (time - start) / 760);
      const ease = 1 - Math.exp(-Math.min(time - previous, 64) / 110);
      previous = time;
      x += (targetX - x) * ease;
      y += (targetY - y) * ease;
      const opening = (1 - t) ** 3;
      const angle = .654 + x * .32 - opening * .22;
      const tilt = .52 + y * .11;
      const a = 1.184 * Math.cos(angle), b = 1.184 * Math.sin(angle);
      const lift = Math.sin(tilt);
      const depth = Math.cos(tilt) / Math.cos(.52);
      const cy = 158 + height * (1 - depth) / 2;
      const matrix = "matrix(" + [a, b * lift, -b, a * lift, 320, cy].join(" ") + ")";
      plate.setAttribute("transform", matrix);
      grille.setAttribute("transform", matrix);
      top.setAttribute("transform", "translate(0 " + (-32 * opening) + ")");
      fins.forEach((fin, i) => {
        const z = (stages - i) * pitch * depth + (0.5 - i / stages) * 52 * opening;
        fin.setAttribute("transform", "translate(0 " + z + ")");
      });
      if (t < 1 || Math.abs(targetX-x) + Math.abs(targetY-y) > .001) schedule();
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function move(event: PointerEvent) {
      if (reduced.matches) return;
      const box = svg!.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, (event.clientX - box.left) * 2 / box.width - 1));
      targetY = Math.max(-1, Math.min(1, (event.clientY - box.top) * 2 / box.height - 1));
      schedule();
    }
    function reset() {
      targetX = targetY = 0;
      if (reduced.matches) x = y = 0;
      schedule();
    }
    if (!reduced.matches) schedule();
    reduced.addEventListener("change", reset);
    if (interactive) {
      svg.addEventListener("pointermove", move);
      svg.addEventListener("pointerleave", reset);
      svg.addEventListener("pointercancel", reset);
    }
    return () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", reset);
      svg.removeEventListener("pointermove", move);
      svg.removeEventListener("pointerleave", reset);
      svg.removeEventListener("pointercancel", reset);
    };
  }, [stages, height, pitch]);
  return (
    <svg ref={surface} viewBox="0 0 640 520" aria-hidden="true" className="vk-stack">
      <defs>
        <linearGradient id={id+"face"} x2=".85" y2="1">
          <stop stopColor="#f8fafc" /><stop offset=".38" stopColor="#b6bfca" />
          <stop offset=".74" stopColor="#e0e5eb" /><stop offset="1" stopColor="#919da9" />
        </linearGradient>
        <linearGradient id={id+"edge"}>
          {["#273444","#8190a3","#485667","#bac5d2","#293440","#111923","#465360"].map((color,i) =>
            <stop key={color} offset={[0,.03,.44,.556,.578,.82,1][i]} stopColor={color} />)}
        </linearGradient>
        <linearGradient id={id+"blue"}>
          {["#1149cd","#549dff","#165cff","#0e42bf","#0a2b7c","#123fb4"].map((color,i) =>
            <stop key={color} offset={[0,.04,.55,.58,.82,1][i]} stopColor={color} />)}
        </linearGradient>
        <radialGradient id={id+"shadow"}>
          <stop stopColor="#050813" stopOpacity=".65"/><stop offset="1" stopColor="#050813" stopOpacity="0"/>
        </radialGradient>
        <rect id={id+"plate"} x="-154" y="-154" width="308" height="308" rx="18" transform={plane}/>
        <g id={id+"slot"}>
          <rect x="-112" y="-5" width="224" height="11" rx="5" fill="#f3f6fa"/>
          <rect x="-112" y="-6" width="224" height="10" rx="5" fill="#131b28"/>
          <rect x="-109" y="-5" width="218" height="3" rx="2" fill="#060b12"/>
        </g>
      </defs>
      <g transform={`translate(0 ${(200-height)/2})`}>
        <ellipse cx="314" cy={215+height} rx="306" ry="104" fill={url("shadow")}/>
        {Array.from({ length: stages }, (_,i) => {
          const y = (stages - i) * pitch;
          return (
            <g data-fin="" key={i} transform={"translate(0 "+y+")"}>
              <use href={"#"+id+"plate"} fill="#080f1c" transform="translate(0 1)" />
              <use href={"#"+id+"plate"} fill={url(i < stages/3 ? "blue" : "edge")} transform={"translate(0 "+(-pitch*.38)+")"} />
              <use href={"#"+id+"plate"} fill="#101825" stroke="#0a111c" transform={"translate(0 "+(-pitch*.74)+")"} />
            </g>
          );
        })}
        <g data-lid="">
        <use href={"#"+id+"plate"} fill={url("edge")} transform="translate(0 7)" />
        <use href={"#"+id+"plate"} fill={url("face")} stroke="#f8fbff" strokeWidth="1.5" />
        <g data-grille="" transform={plane}>
          {[-133,133].flatMap(x => [-133,133].map(y => (
            <g key={x+","+y} transform={"translate("+x+" "+y+")"}>
              <circle r="8" fill="#f6f7fa"/><circle cy="-1" r="7" fill="#4a5360"/>
              <circle cy="-1" r="5.5" fill="#a5adbb"/><path d="M-3 -1h6M0 -4v6" stroke="#20252c" strokeWidth="2"/>
            </g>
          )))}
          {Array.from({length: 11}, (_,i) => <use key={i} href={"#"+id+"slot"} y={-109+i*17}/>)}
          <path d="M-93 76l-20 23h18l-2 16 21-24h-18Z" fill="#104bd4"/>
          <text x="-67" y="103" fontSize="22" fontWeight="600" fill="#1b2533">VoltKeeper</text>
          {Array.from({length: 12}, (_,i) => <rect key={i} x={52+i*5} y="86" width="2" height={i%4 ? 12 : 20} fill="#435062"/>)}
        </g>
        </g>
      </g>
    </svg>
  );
}
