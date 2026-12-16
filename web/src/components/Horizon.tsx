import { useEffect, useState } from "react";

export function Horizon() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return <div className="horizon">
    <svg viewBox="0 0 360 148" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#35255f"/><stop offset=".46" stopColor="#a568a2"/>
          <stop offset=".74" stopColor="#ff967d"/><stop offset="1" stopColor="#ffcd83"/>
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#ffac62"/><stop offset="1" stopColor="#ff9571" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id="shade"><stop stopColor="#201736" stopOpacity=".75"/><stop offset=".65" stopColor="#26163a" stopOpacity="0"/></linearGradient>
        <path id="pine" d="M0 0L-4 13H-2L-7 22H-4L-10 33H10L4 22H7L2 13H4Z"/>
        <path id="star" d="M0-3L.7-.7 3 0 .7.7 0 3-.7.7-3 0-.7-.7Z"/>
      </defs>
      <path fill="url(#sky)" d="M0 0H360V148H0Z"/>
      <circle cx="264" cy="83" r="106" fill="url(#glow)"/>
      <g fill="#fff4cb">
        {[[180,22],[209,48],[305,30],[333,14],[128,15],[236,17],[181,67]].map(([x,y],i)=>
          <use key={i} href="#star" transform={`translate(${x} ${y}) scale(${i%2 ? .45 : 1})`}/>)}
        <circle cx="264" cy="83" r="33"/>
      </g>
      <path stroke="#ffd3a0" strokeWidth="2" strokeLinecap="round" d="M202 80h46m-23 6h34m20-11h41m-14-5h20"/>
      <path fill="#ac587e" d="M0 98L64 70 110 98 155 82 191 96 218 88 251 103 277 98 313 80 330 84 360 66V148H0Z"/>
      <path fill="#694478" d="M0 91L55 85 99 100 131 90 142 95 159 91 193 107 209 104 247 114 288 104 326 91 360 83V148H0Z"/>
      <path fill="#392955" d="M0 103L46 94 82 106 113 105 154 118 217 127 256 121 308 111 360 95V148H0Z"/>
      <path fill="url(#shade)" d="M0 0H360V148H0Z"/>
      <g fill="#1c192e">
        <path d="M0 114Q60 112 140 135T360 105V148H0Z"/>
        {[[1,76,1.5],[14,93,1],[26,86,1.25],[41,100,.8],[53,105,.7],[63,99,1],[76,112,.6],[88,114,.6],[108,117,.6],[292,112,.8],[305,101,1],[315,109,.7],[326,83,1.35],[339,95,1],[353,62,1.65],[360,85,1]].map(([x,y,s])=>
          <use key={x} href="#pine" transform={`translate(${x} ${y}) scale(${s})`}/>)}
      </g>
    </svg>
    <time dateTime={now.toISOString()}>
      <strong>{now.toLocaleTimeString([], {hour:"2-digit", minute:"2-digit", hourCycle:"h23"})}</strong>
      {now.toLocaleDateString([], {weekday:"long", month:"short", day:"numeric"})}
    </time>
  </div>;
}
