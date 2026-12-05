// Pure helpers, independent of the UI or model runtime.
export const MODES={tiny:{label:'Tiny',step:8,overlap:0},base:{label:'Base',step:16,overlap:3},small:{label:'Small',step:24,overlap:4},medium:{label:'Medium',step:24,overlap:4}};
export const PATRIMOINE=['Françoise Choay','Alois Riegl','John Ruskin','Eugène Viollet-le-Duc','Camillo Boito','Cesare Brandi','Gustavo Giovannoni','Victor Horta','Henry van de Velde','Le Corbusier','ICOMOS','UNESCO','ICCROM','Charte de Venise','Document de Nara','Charte de Burra','patrimonialisation','authenticité','intégrité','réversibilité','conservation intégrée','anastylose','stratigraphie','réaffectation','restauration','architecture vernaculaire','valeur d’ancienneté','valeur d’usage','patrimoine immatériel','urban.brussels','CoBAT'];
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function glossary(course,manual=''){
  const terms=new Map();const add=(s)=>{s=String(s||'').trim();if(s.length>=3&&s.length<=100&&!terms.has(norm(s)))terms.set(norm(s),s)};
  manual.split(/[,;\n]+/).forEach(add);add(course.teacher);const docs=(course.docs||[]).filter(d=>['word','powerpoint','pdf','personal'].includes(d.kind));const text=docs.map(d=>d.text.slice(0,200000)).join('\n').slice(0,600000);
  for(const term of PATRIMOINE)if(text.toLocaleLowerCase().includes(term.toLocaleLowerCase()))add(term);
  // Proper names / acronyms are candidates, not verified entities.
  const counts=new Map();for(const m of text.matchAll(/\b[A-ZÀ-ÖØ-Þ][\p{L}’'\-]{2,}(?:\s+(?:(?:de|du|des|van|von)\s+)?[A-ZÀ-ÖØ-Þ][\p{L}’'\-]{2,}){1,3}\b|\b[A-Z]{3,8}\b/gu)){const s=m[0].replace(/\s+/g,' ');counts.set(s,(counts.get(s)||0)+1)}
  [...counts].sort((a,b)=>b[1]-a[1]).slice(0,45).forEach(([s])=>add(s));return [...terms.values()].slice(0,100);
}
export function mergeOverlap(previous,current){
  const a=String(previous||'').trim().split(/\s+/).filter(Boolean),b=String(current||'').trim().split(/\s+/).filter(Boolean);
  // Conservative exact match of >= 3 normalized words. Do not silently drop nonmatching words.
  for(let n=Math.min(24,a.length,b.length);n>=3;n--){if(a.slice(-n).every((w,i)=>norm(w)&&norm(w)===norm(b[i])))return {text:b.slice(n).join(' '),matched:n};}
  return {text:b.join(' '),matched:0};
}
export function audioStats(pcm){let sum=0,peak=0;for(const x of pcm){sum+=x*x;peak=Math.max(peak,Math.abs(x))}return {rms:Math.sqrt(sum/Math.max(1,pcm.length)),peak};}
