import takes from "./dialogue.json";
// Match the full line so edits and alternate branches never play stale audio.
const women = new Set("Meera Devi Revati Shilpa Vani Suma Mallige Indira Uma Tara Kavitha Savitri Kusuma Mala Manju Lakshmi Sumi Radha Jaya Anila Leela Nila Sarasu Padma Devika Nandini Vasanti Belli Megha Girija Sumati Veena Chitra".split(" "));
const profiles = {
  Veer: [.99,1], Devendra:[.94,.94], Meera:[.98,.95],
  Devi:[1.07,1.03], Kannan:[.84,.93], Revati:[1,.95]
};
const indianEnglish=v=>/^en[-_]in(?:$|[-_])/i.test(v.lang);
function cast(name, voices) {
  const role=name.replace(/^Elder /,"");
  const woman=women.has(role);
  const seed=Array.from(role).reduce((acc,c)=>(acc*31+c.charCodeAt(0))>>>0,0);
  const [pitch,rate]=profiles[role] || [(woman?1.02:.88)+(seed%6)*.025,.91+(seed%7)*.022];
  const english=voices.filter(v=>/^en\b/i.test(v.lang.replace("_","-")));
  const preferred=woman ? /zira|female|samantha|heera|veena|neerja|aditi|kavya|swara|karen|victoria|aria|hazel|moira|susan/i
    : /david|mark|male\b|daniel|ravi|prabhat|pranav|ishan|alex|fred|ryan|george|rishi/i;
  // Select the locale first. Voice names vary across OS and browser vendors.
  const indian=english.filter(indianEnglish);
  const pool=indian.length?indian:english;
  const matches=pool.filter(v=>preferred.test(v.name) && (woman || !/female/i.test(v.name)));
  const candidates=matches.length?matches:pool;
  const natural=candidates.filter(v=>/natural|neural|premium|enhanced/i.test(v.name));
  const options=natural.length?natural:candidates;
  const index=role==="Veer"?0:role==="Devendra"?1:seed;
  return {voice:options.length?options[index%options.length]:null,pitch,rate};
}

export function createVoices(settings, animate) {
  const synth=window.speechSynthesis;
  const canSpeak=!!synth && !!window.SpeechSynthesisUtterance;
  const canPlay=typeof Audio!=="undefined";
  const supported=canSpeak || canPlay;
  let available=[], current=null, sequence=0, timer;
  function refresh(){
    if(!canSpeak)return;
    available=synth.getVoices().filter(v=>v.localService || indianEnglish(v));
  }
  function description(){
    if(!supported)return "Speech unavailable";
    refresh();
    if(canPlay)return "Indian English · Recorded scenes + device voices";
    return available.some(indianEnglish)?"Indian English · Browser voices":"Device voices";
  }
  if(canSpeak){
    refresh();
    synth.addEventListener?.("voiceschanged",refresh);
  }
  function stop(){
    sequence++;
    clearTimeout(timer);
    animate(null);
    if(current){
      if(current.pause){
        current.onplaying=current.onended=current.onerror=null;
        current.pause();
      }else{
        current.onstart=current.onend=current.onerror=null;
        synth.cancel();
      }
      current=null;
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
    function next(fallback=false){
      if(token!==sequence)return;
      animate(null);
      if(index===lines.length){onDone?.(true);return;}
      const [name,raw]=lines[index++];
      const text=raw.replace(/\s*\([^)]*honor\)/gi,"").replace(/[“”]/g,"").trim();
      const file=takes[name.replace(/^Elder /,"")]?.[text];
      if(canPlay && file && !fallback){
        const clip=current=new Audio("dialogue/"+file+".mp3");
        clip.volume=level;
        const live=()=>token===sequence && current===clip;
        const retry=()=>{
          if(!live())return;
          clearTimeout(timer);
          current=null;
          clip.pause();
          if(document.hidden){animate(null);onDone?.(false);return;}
          index--;
          next(true);
        };
        clip.onplaying=()=>{
          if(!live())return;
          clip.onplaying=null;
          onLine?.(name,text);
          animate(name);
        };
        clip.onended=()=>{
          if(!live())return;
          clearTimeout(timer);
          current=null;
          next();
        };
        clip.onerror=retry;
        timer=setTimeout(retry,7000+text.length*125);
        clip.play().catch(retry);
        return;
      }
      if(!canSpeak){onDone?.(false);return;}
      const {voice,pitch,rate}=cast(name,available);
      const utterance=current=new SpeechSynthesisUtterance(text);
      utterance.lang=voice?.lang || "en-IN";
      if(voice)utterance.voice=voice;
      utterance.pitch=pitch;
      utterance.rate=rate*(text.endsWith("?")?1.02:text.includes("…")?.96:1);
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
  return {play,stop,supported,description,enabled:()=>supported && settings().enabled && settings().level>0};
}
