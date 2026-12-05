// Institutional discovery, not a crawler. No keys, proxies or private course text.
const arr=v=>Array.isArray(v)?v:v==null?[]:[v];
const clean=v=>arr(v).map(x=>String(x??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean).join(' ; ');
const url=v=>{try{const u=new URL(String(v));return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
const date=()=>new Date().toISOString().slice(0,10);
const base='https://data.unesco.org/api/explore/v2.1/catalog/datasets/';
const record=(p)=>({provider:p.provider,title:p.title,authors:p.authors||'',year:p.year||'',venue:p.venue||'',url:p.url,doi:'',openURL:'',abstract:p.abstract||'',contentType:p.contentType||'notice',details:p.details||'',license:p.license||'',retrieved:date()});
export function parseUnesdoc(j){return arr(j?.results).map(x=>record({provider:'UNESCO · UNESDOC',title:clean(x.title),authors:clean(x.creator||x.author||x.authors),year:clean(x.year||x.date),venue:clean(x.document_type||x.type),url:url(x.url),details:[x.document_code?'Code : '+clean(x.document_code):'',x.language?'Langue : '+clean(x.language):''].filter(Boolean).join('\n'),license:'Catalogue UNESCO DataHub, CC BY-SA 4.0 (la licence du document lui-même peut différer).'})).filter(x=>x.title&&x.url)}
export function parseWorldHeritage(j){return arr(j?.results).map(x=>{const id=clean(x.id_no||x.id);const link=/^\d+$/.test(id)?'https://whc.unesco.org/fr/list/'+id+'/':url(x.url)||'';return record({provider:'UNESCO · Patrimoine mondial',title:clean(x.name_fr||x.name_en),authors:'UNESCO / Centre du patrimoine mondial',year:clean(x.date_inscribed||x.year_of_inscription||x.inscription_year),venue:'Liste du patrimoine mondial',url:link,abstract:clean(x.short_description_fr||x.short_description_en),contentType:'official-description',details:[x.criteria_txt||x.criteria?'Critères : '+clean(x.criteria_txt||x.criteria):'',x.category?'Catégorie : '+clean(x.category):''].filter(Boolean).join('\n'),license:'Source : UNESCO DataHub, whc001. Copyright © 1992 - '+new Date().getFullYear()+' UNESCO/World Heritage Centre. Respecter les conditions de réutilisation.'})}).filter(x=>x.title&&x.url)}
export function institutionalEndpoints(query){const q=String(query||'').trim().slice(0,300).replace(/[^\p{L}\p{N}\s'-]/gu,' ').replace(/\s+/g,' ').trim();if(!q)return [];const params=new URLSearchParams({where:'search('+JSON.stringify(q)+')',limit:'12'});return [{name:'UNESCO · UNESDOC',url:base+'doc001/records?'+params,parse:parseUnesdoc},{name:'UNESCO · Patrimoine mondial',url:base+'whc001/records?'+params,parse:parseWorldHeritage}]}
// Curated pointers only; never represented as downloaded or read publications.
export const directory=[
 ['UNESCO','Convention du patrimoine mondial (1972)','https://whc.unesco.org/fr/conventiontexte','convention 1972 patrimoine mondial protection valeur universelle'],
 ['UNESCO','Orientations de mise en œuvre de la Convention','https://whc.unesco.org/fr/orientations','authenticité intégrité critères gestion valeur universelle patrimoine mondial'],
 ['UNESCO','Textes fondamentaux de la Convention','https://whc.unesco.org/en/basictexts/','convention textes fondamentaux orientations'],
 ['UNESCO','Bibliothèque numérique UNESDOC','https://unesdoc.unesco.org/','publication archives histoire patrimoine unesco'],
 ['UNESCO','Liste du patrimoine mondial','https://whc.unesco.org/fr/list/','sites monuments belgique patrimoine mondial architecture'],
 ['ICOMOS','Chartes et textes doctrinaux','https://www.icomos.org/charters-and-doctrinal-texts/','venise nara authenticité burra charte doctrine conservation restauration'],
 ['ICOMOS','Ressources documentaires','https://www.icomos.org/icomos-documentary-resources/','publication conservation restauration théorie documentation'],
 ['ICCROM','Bibliothèque de conservation et restauration','https://www.iccrom.org/resources/iccrom-library','matériaux techniques conservation restauration bibliothèque'],
 ['Conseil de l’Europe','Convention de Faro (2005)','https://www.coe.int/en/web/culture-and-heritage/faro-convention','faro 2005 participation communauté société droit patrimoine'],
 ['Conseil de l’Europe','Convention de Grenade (1985)','https://www.coe.int/en/web/culture-and-heritage/granada-convention','grenade 1985 architecture protection conservation intégrée'],
 ['Getty Conservation Institute','Publications','https://www.getty.edu/conservation-institute/publications/','matériaux conservation restauration recherche technique'],
 ['IRPA / KIK','BALaT — documentation du patrimoine belge','https://www.kikirpa.be/fr/infotheque/balat','belgique photographie archives restauration patrimoine artistique'],
 ['urban.brussels','Inventaire du patrimoine architectural','https://monument.heritage.brussels/fr/inventaire/','bruxelles belgique architecture inventaire monuments horta'],
 ['Europeana','Collections Architecture','https://www.europeana.eu/fr/architecture','archives architecture photographie histoire europe'],
 ['KBR','Bibliothèque royale de Belgique','https://www.kbr.be/fr/','archives belgique histoire livres'],
 ['Persée','Publications scientifiques','https://www.persee.fr/','articles histoire sciences humaines'],
 ['OpenEdition','Publications en sciences humaines','https://www.openedition.org/','articles livres histoire sciences humaines']
].map(([institution,title,url,tags])=>({institution,title,url,tags}));
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function directorySearch(query=''){const terms=norm(query).match(/[\p{L}\p{N}]+/gu)?.filter(w=>w.length>3)||[];return directory.map((x,i)=>({x,i,score:terms.filter(t=>norm(x.institution+' '+x.title+' '+x.tags).includes(t)).length})).sort((a,b)=>b.score-a.score||a.i-b.i).map(r=>r.x)}
