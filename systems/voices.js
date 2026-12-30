// Browser speech keeps dynamic dialogue playable without a network service or audio pack.
const women = new Set("Meera Devi Revati Shilpa Vani Suma Mallige Indira Uma Tara Kavitha Savitri Kusuma Mala Manju Lakshmi Sumi Radha Jaya Anila Leela Nila Sarasu Padma Devika Nandini".split(" "));
const profiles = {
  Veer: [.94,1], Devendra:[.78,.89], Meera:[.91,.90],
  Devi:[1.07,1.03], Kannan:[.84,.93], Revati:[1,.95]
};
function cast(name, voices) {
  const role=name.replace(/^Elder /,"");
  const woman=women.has(role);
  const seed=Array.from(role).reduce((acc,c)=>(acc*31+c.charCodeAt(0))>>>0,0);
  const [pitch,rate]=profiles[role] || [(woman?1.02:.88)+(seed%6)*.025,.91+(seed%7)*.022];
  const english=voices.filter(v=>/^en\b/i.test(v.lang.replace("_","-")));
  const preferred=woman ? /zira|female|samantha|heera|veena|neerja|karen|victoria|aria|hazel|moira|susan/i
    : /david|mark|male\b|daniel|ravi|prabhat|alex|fred|ryan|george|rishi/i;
  const match=english.filter(v=>preferred.test(v.name) && (woman || !/female/i.test(v.name)));
  const pool=match.length?match:english;
  const indian=pool.filter(v=>/^en[-_]in/i.test(v.lang));
  const options=indian.length?indian:pool;
  const index=role==="Veer"?0:role==="Devendra"?1:seed;
  return {voice:options.length?options[index%options.length]:null,pitch,rate};
}

export function createVoices(settings, animate) {
  const synth=window.speechSynthesis;
  const supported=!!synth && !!window.SpeechSynthesisUtterance;
  let available=[], current=null, sequence=0, timer;
  function refresh(){
    available=synth.getVoices().filter(v=>v.localService);
  }
  if(supported){
    refresh();
    synth.addEventListener?.("voiceschanged",refresh);
  }
  function stop(){
    sequence++;
    clearTimeout(timer);
    animate(null);
    if(current){
      current.onstart=current.onend=current.onerror=null;
      current=null;
      synth.cancel();
    }
  }
  function play(lines, onLine, onDone){
    stop();
    const token=sequence;
    const {level,enabled}=settings();
    if(!enabled || !level || !supported || document.hidden){
      onDone?.(false);
      return;
    }
    refresh();
    let index=0;
    function next(){
      if(token!==sequence)return;
      animate(null);
      if(index===lines.length){onDone?.(true);return;}
      const [name,raw]=lines[index++];
      const text=raw.replace(/\s*\([^)]*honor\)/gi,"").replace(/[“”]/g,"").trim();
      const {voice,pitch,rate}=cast(name,available);
      const utterance=current=new SpeechSynthesisUtterance(text);
      utterance.lang=voice?.lang || "en-IN";
      if(voice)utterance.voice=voice;
      utterance.pitch=pitch;
      utterance.rate=rate;
      utterance.volume=level;
      const live=()=>token===sequence && current===utterance;
      const failed=()=>{
        if(!live())return;
        stop();
        onDone?.(false);
      };
      utterance.onstart=()=>{
        if(!live())return;
        onLine?.(name,text);
        animate(name);
      };
      utterance.onend=()=>{
        if(!live())return;
        clearTimeout(timer);
        current=null;
        next();
      };
      utterance.onerror=failed;
      // A missing voice or stalled engine must never lock progression.
      timer=setTimeout(failed,6000+text.length*120);
      try{synth.speak(utterance)}catch{failed()}
    }
    next();
  }
  // Restore the final subtitle if a two-speaker exchange loses focus.
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden && current)current.onerror?.();
  });
  window.addEventListener("pagehide",stop);
  return {play,stop,supported,enabled:()=>supported && settings().enabled && settings().level>0};
}
