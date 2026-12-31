import terrainURL from "../atlas.webp";

export const terrain=new Image();
terrain.src=terrainURL;
const paths={
 Map:"M2 5L8 3 16 6 22 4V19L16 21 8 18 2 20Z M8 3V18M16 6V21M11 10L14 14M14 10L11 14",
 Quests:"M12 2A10 10 0 1 0 12.01 2M12 6V13M12 16V18",
 Inventory:"M8 3H16L14 7Q26 17 17 21H7Q-2 17 10 7ZM7 7H17M9 10L7 14M15 10L17 14",
 Character:"M12 2A5 5 0 1 0 12.01 2M3 21Q3 13 12 13T21 21Z",
 Codex:"M12 6Q8 3 2 4V19Q8 18 12 21Q16 18 22 19V4Q16 3 12 6V21",
 town:"M2 12L12 3 22 12H2M5 12V21H19V12M10 21V15H14V21",
 fort:"M4 21V4H7V8H10V4H14V8H17V4H20V21H4M10 21V15H14V21M3 11H21",
 temple:"M2 22H22M4 18H20M6 14H18M8 10H16M10 6H14M12 2V5M5 21L11 5H13L19 21M11 21V18H13V21",
 palace:"M2 21H22M4 21V13H20V21M8 21V13M16 21V13M3 11L12 4 21 11ZM12 4V1",
 port:"M12 2A3 3 0 1 0 12.01 2M12 8V22M6 10H18M2 14Q4 21 12 22Q20 21 22 14M2 18V14L6 16M18 16L22 14V18",
 peak:"M1 20L10 4 15 13 18 8 23 20ZM6 12L10 14 12 9",
 leaf:"M12 22Q10 6 22 3Q22 16 12 16M12 19Q1 18 2 7Q11 8 12 19",
 focus:"M12 4A8 8 0 1 0 12.01 4M12 1V8M12 16V23M1 12H8M16 12H23"
};
const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';
export function atlasUI(){
 const tabs=["Map","Quests","Inventory","Character","Codex"];
 const rows=[["◈","Capital / Main City"],["◇","Town / Village"],["fort","Fort / Citadel"],["palace","Palace"],["temple","Temple"],["port","Port / Harbor"],["━","Active Route"],["─","Road"],["┄","Sea Route"],["▲","Current Location"]];
 return `<div class="mapFrame"><canvas id="atlas" width="1250" height="850" aria-label="World map"></canvas>
 <nav id="mapTabs"><button>Q</button>${tabs.map(s=>'<button aria-label="'+s+'">'+icon(s)+'<span>'+s+'</span></button>').join("")}<button>E</button></nav>
 <details id="atlasLegend" open><summary>Legend</summary>${rows.map(([i,s])=>'<div><b>'+(paths[i]?icon(i):i)+'</b>'+s+'</div>').join("")}</details>
 <div id="zoomKeys"></div><button id="centerMap" title="Locate me" aria-label="Locate me">${icon('focus')}</button>
 <details id="routeBox"><summary><small id="mapKind"></small><strong id="mapName"></strong></summary><p id="mapTask"></p><strong id="mapDistance"></strong><div id="mapbar"></div></details>
 <div id="atlasFoot"><span>◩ &nbsp; Set Waypoint</span><button id="removePin">◪ &nbsp; Remove Marker</button><button id="exitMap"><kbd>Esc</kbd> Close Map</button></div></div>`;
}
export function crest(a,loc,x,y){
 const n=loc.name.toLowerCase();
 const type=/fort|citadel/.test(n)?"fort":/temple|hampi|beluru|halebidu/.test(n)?"temple":/palace|capital/.test(n)?"palace":/isle|island|haven|port/.test(n)?"port":/pass|hill/.test(n)?"peak":/field|terrace|grove|halli/.test(n)?"leaf":"town";
 a.save();a.translate(x,y);a.fillStyle="#0a0c08eb";a.strokeStyle="#c09b54";a.lineWidth=1;
 a.beginPath();a.arc(0,0,13,0,Math.PI*2);a.fill();a.stroke();
 a.scale(.74,.74);a.translate(-12,-12);a.lineWidth=2;a.strokeStyle="#ffdf98";a.stroke(new Path2D(paths[type]));a.restore();
}
export function compass(a){
 a.save();a.translate(98,108);a.lineWidth=1.25;a.setLineDash([]);a.lineJoin="round";
 a.fillStyle="#050807bd";a.strokeStyle="#e2b968";
 for(const r of [55,51,38,11]){
  a.beginPath();a.arc(0,0,r,0,Math.PI*2);if(r===55)a.fill();a.stroke();
 }
 for(let j=0;j<64;j++){
  a.rotate(Math.PI/32);a.fillStyle="#d9ab5e";a.fillRect(-.6,47,1.2,j%4?2:5);
 }
 for(let j=0;j<8;j++){
  for(const s of [-1,1]){
   a.beginPath();a.moveTo(0,j%2?-36:-54);a.lineTo(7*s,-6);a.lineTo(0,0);a.closePath();
   a.fillStyle=!j?"#c6321f":s>0?"#39210d":"#ecc177";a.fill();a.stroke();
  }a.rotate(Math.PI/4);
 }
 a.font="bold 19px Georgia";a.textAlign="center";a.fillStyle="#ffdfa1";
 for(const [t,x,y] of [["N",0,-59],["S",0,74],["E",68,7],["W",-68,7],["◈",0,6]])a.fillText(t,x,y);
 a.restore();
}
