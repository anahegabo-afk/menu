{
'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS={get(k,d){try{const v=localStorage.getItem('menuapp:'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},
          set(k,v){try{localStorage.setItem('menuapp:'+k,JSON.stringify(v))}catch(e){}}};
const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DOW=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const MEALS=[['comida','Comida'],['cena','Cena']];
const ACT={sedentaria:1.2,ligera:1.375,moderada:1.55,alta:1.725};
const ACT_L={sedentaria:'Sedentaria',ligera:'Ligera',moderada:'Moderada',alta:'Alta'};
const OBJ={mantener:['Mantener',0],suave:['Déficit suave (−300 kcal)',300],moderado:['Déficit moderado (−500 kcal)',500]};
const TAGS={taper:'Táper',oficina:'Oficina',sobras:'Sobras',libre:'Libre'};
const TICK='<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CLOCK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg>';

/* ---------- dates ---------- */
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const longDate=s=>{const d=parse(s);return `${d.getDate()} de ${MESES[d.getMonth()]}`};
const today=()=>ymd(new Date());
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};

/* ---------- menu ---------- */
function validar(m){
  const e=[];
  if(!m||typeof m!=='object'||Array.isArray(m))return['No es un objeto JSON.'];
  if(!m.semana||!isDate(m.semana.inicio)||!isDate(m.semana.fin))e.push('Falta "semana" con "inicio" y "fin" en formato AAAA-MM-DD.');
  if(!Array.isArray(m.personas))e.push('Falta la lista "personas".');
  if(!Array.isArray(m.dias)||!m.dias.length)e.push('Falta la lista "dias".');
  if(!m.recetas||typeof m.recetas!=='object')e.push('Falta el bloque "recetas".');
  if(e.length)return e;
  m.dias.forEach((d,i)=>{
    if(!d||!isDate(d.fecha)){e.push(`Día ${i+1}: la "fecha" no es válida.`);return}
    MEALS.forEach(([k])=>{const p=d[k];if(p==null)return;
      if(typeof p.titulo!=='string')e.push(`${d.fecha} (${k}): falta "titulo".`);
      if(p.para!=null&&!Array.isArray(p.para))e.push(`${d.fecha} (${k}): "para" debe ser una lista.`);
      if(p.receta!=null&&!m.recetas[p.receta])e.push(`${d.fecha} (${k}): la receta "${p.receta}" no existe.`)});
    if(d.preparar!=null&&!Array.isArray(d.preparar))e.push(`${d.fecha}: "preparar" debe ser una lista.`)});
  Object.entries(m.recetas).forEach(([id,r])=>{
    if(!r||!(Number(r.raciones)>0))e.push(`Receta "${id}": "raciones" debe ser un número mayor que 0.`);
    else{if(!Array.isArray(r.ingredientes))e.push(`Receta "${id}": faltan "ingredientes".`);
         if(!Array.isArray(r.pasos))e.push(`Receta "${id}": faltan "pasos".`)}});
  if(m.compra!=null&&!Array.isArray(m.compra))e.push('"compra" debe ser una lista de secciones.');
  if(m.productos!=null&&(typeof m.productos!=='object'||Array.isArray(m.productos)))e.push('"productos" debe ser un objeto.');
  if(m.compra_fija!=null&&!Array.isArray(m.compra_fija))e.push('"compra_fija" debe ser una lista.');
  if(m.glosario!=null&&(typeof m.glosario!=='object'||Array.isArray(m.glosario)))e.push('"glosario" debe ser un objeto.');
  return e.slice(0,10);
}
function normalize(m){
  m.notas=Array.isArray(m.notas)?m.notas:[];m.compra=Array.isArray(m.compra)?m.compra:[];
  m.personas=m.personas.filter(p=>p&&p.id);
  m.dias.forEach(d=>{d.preparar=Array.isArray(d.preparar)?d.preparar:[];
    MEALS.forEach(([k])=>{const p=d[k];if(p){p.etiquetas=Array.isArray(p.etiquetas)?p.etiquetas:[];p.para=Array.isArray(p.para)?p.para.map(String):[]}})});
  Object.values(m.recetas).forEach(r=>{r.pasos=r.pasos||[];r.ingredientes=r.ingredientes||[]});
  m.dias.sort((a,b)=>a.fecha<b.fecha?-1:1);
  return m;
}
const clone=o=>JSON.parse(JSON.stringify(o));
let menu=LS.get('menu',null);
if(!menu||validar(menu).length)menu=clone(window.MENU_DEFAULT);
normalize(menu);
const blank=()=>({compra:{},tareas:{},ing:{},mise:{},para:{},extra:{},hideCompra:false});
let S=Object.assign(blank(),LS.get('state',{}));
let P=LS.get('perfiles',null)||[];
let R=Object.assign({desayuno:20,comida:35,merienda:10,cena:30},LS.get('reparto',{}));
let T=LS.get('timers',[]);
let CH=LS.get('chat',[]);
function syncPeople(){menu.personas.forEach(p=>{if(!P.some(x=>x.id===String(p.id)))P.push({id:String(p.id),nombre:String(p.nombre||p.id)})})}
syncPeople();
{const pz=P.find(p=>p.id==='pareja'&&p.nombre==='Pareja');if(pz)pz.nombre='Ire'}
const save=()=>{LS.set('state',S);LS.set('perfiles',P);LS.set('reparto',R);LS.set('timers',T);LS.set('chat',CH)};

const dayOf=f=>menu.dias.find(d=>d.fecha===f);
const dayName=d=>d.nombre||DOW[parse(d.fecha).getDay()];
const person=id=>P.find(p=>p.id===id);
const nameOf=id=>person(id)?.nombre||menu.personas.find(p=>String(p.id)===id)?.nombre||id;
const pkey=(d,k)=>d.fecha+'|'+k;
const paraOf=(d,k)=>S.para[pkey(d,k)]||d[k].para;
function fromKey(key){const[f,k]=key.split('|');const d=dayOf(f);return d&&d[k]?[d,k]:null}

/* ---------- raciones ---------- */
function platosDe(rid){const o=[];menu.dias.forEach(d=>MEALS.forEach(([k])=>{if(d[k]&&d[k].receta===rid)o.push([d,k])}));return o}
function rawRaciones(rid){const r=menu.recetas[rid];let n=Number(r.raciones)||1;
  platosDe(rid).forEach(([d,k])=>n+=paraOf(d,k).length-d[k].para.length);return n+(S.extra[rid]||0)}
const racionesDe=rid=>Math.max(1,rawRaciones(rid));

function calc(p){
  if(!p)return null;const w=+p.peso,h=+p.altura,a=+p.edad;
  if(!(w>0&&h>0&&a>0&&ACT[p.actividad]&&(p.sexo==='mujer'||p.sexo==='hombre')))return null;
  const bmr=10*w+6.25*h-5*a+(p.sexo==='hombre'?5:-161);
  const tdee=bmr*ACT[p.actividad];const imc=w/((h/100)**2);
  const bloqueo=imc<18.5||a<18;
  const obj=bloqueo?'mantener':(OBJ[p.objetivo]?p.objetivo:'mantener');
  const def=Math.min(OBJ[obj][1],tdee*.2);
  const min=Math.max(bmr,p.sexo==='hombre'?1600:1400);
  let target=tdee-def,tope=false;if(target<min){target=min;tope=true}
  return{bmr,tdee,imc,bloqueo,obj,def,target,tope,min};
}
function reparto(d,k){
  const p=d[k],r=menu.recetas[p.receta];if(!r)return null;
  const ids=paraOf(d,k);if(!ids.length)return[];
  const t=ids.map(id=>{const c=calc(person(id));return c?c.target*(+R[k]||0)/100:0});
  const ok=t.every(x=>x>0),sum=t.reduce((a,b)=>a+b,0);
  return ids.map((id,i)=>{const sh=ok?ids.length*t[i]/sum:1;return{id,sh,kcal:sh*(+r.kcal_racion||0),perfil:ok}});
}
const fmt1=n=>{const v=Math.round(n*10)/10;return(Number.isInteger(v)?String(v):v.toFixed(1)).replace('.',',')};
const kc=n=>String(Math.round(n/5)*5);
const big=n=>Math.round(n).toLocaleString('es-ES',{useGrouping:true});
function repTxt(rep,r){
  if(!rep||!rep.length)return'';
  return rep.map(x=>{const v=Math.round(x.sh*10)/10;return `${esc(nameOf(x.id))}: ${fmt1(x.sh)} ${v===1?'ración':'raciones'}${r.kcal_racion?` (≈ ${kc(x.kcal)} kcal)`:''}`}).join(' · ');
}

/* ---------- escalado ---------- */
function rnd(q,u,name){
  const n=String(name).toLowerCase();
  if(u==='g'||u==='ml'){const s=q>200?10:5;return Math.max(s,Math.round(q/s)*s)}
  if(u==='lata'||/huevo/.test(n))return Math.max(1,Math.ceil(q-1e-9));
  if(u==='diente')return Math.max(1,Math.round(q));
  return Math.max(.5,Math.round(q*2)/2);
}
const numTxt=q=>{const i=Math.floor(q+1e-9),fr=q-i;if(Math.abs(fr-.5)<.01)return(i?i:'')+'½';return String(Math.round(q*100)/100).replace('.',',')};
const UNIT={g:'g',ml:'ml',cda:['cda','cdas'],cdta:['cdta','cdtas'],diente:['diente','dientes'],lata:['lata','latas']};
function ingTxt(ing,f){
  const nm=esc(ing.nombre);
  if(ing.cantidad==null||ing.cantidad===''||!isFinite(+ing.cantidad))return nm;
  let q=+ing.cantidad;if(ing.escala!==false&&f!==1)q=rnd(q*f,ing.unidad,ing.nombre||'');
  const u=UNIT[ing.unidad];
  if(!ing.unidad||ing.unidad==='ud')return `<b>${numTxt(q)}</b> ${nm}`;
  const us=Array.isArray(u)?u[q>1?1:0]:(u||esc(ing.unidad));
  return `<b>${numTxt(q)} ${us}</b> de ${nm}`;
}

/* ---------- compra automática ----------
   Si el menú trae "productos", la lista se calcula sumando los ingredientes de
   cada receta por sus raciones reales (cambian con los chips de quién come).
   Ingrediente: "producto": "<id>" (o lista de ids). Plato: "desde_casa": true
   (sus ingredientes van a «Comprueba que tienes en casa») y "extras": [ingrediente]
   para lo que se añade solo a ese plato, escalado por personas.
   "compra_fija": [{producto, cantidad, uso} | {texto, seccion}] para lo que no sale de recetas. */
const CASA='Comprueba que tienes en casa';
const SECS=['Carnicería','Mercadona · Proteína y lácteos','Mercadona · Verdura y fruta','Mercadona · Despensa'];
const autoCompra=()=>!!(menu.productos&&typeof menu.productos==='object'&&Object.keys(menu.productos).length);
const esCasa=rid=>{const pl=platosDe(rid);return pl.length>0&&pl.every(([d,k])=>d[k].desde_casa)};
const corto=rid=>menu.recetas[rid]?.corto||menu.recetas[rid]?.titulo||'';
function qtyOf(ing,f){
  if(ing.cantidad==null||ing.cantidad===''||!isFinite(+ing.cantidad))return null;
  const q=+ing.cantidad,k=Number(ing.factor_compra)||1;if(ing.escala===false||f===1)return q*k;
  return rnd(q*f,ing.unidad,ing.nombre||'')*k;
}
function prodTxt(pr,o){
  if(pr.texto)return pr.texto;
  const nm=pr.nombre||'',u=pr.unidad||'ud',q=o.q;
  if(!(q>0))return nm.charAt(0).toUpperCase()+nm.slice(1);
  if(u==='g')return q>=1000?`${fmt1(q/1000)} kg de ${nm}`:`${Math.round(q)} g de ${nm}`;
  if(u==='ml')return q>=1000?`${fmt1(q/1000)} l de ${nm}`:`${Math.round(q)} ml de ${nm}`;
  const n=Math.ceil(q-1e-9);return `${n} ${n===1?nm:(pr.plural||nm)}`;
}
function compraCalc(){
  const acc={};
  const add=(ing,f,casa,uso)=>{
    if(!ing||ing.producto==null||!(f>0))return;
    const ids=(Array.isArray(ing.producto)?ing.producto:[ing.producto]).filter(id=>menu.productos[id]);
    const q=ids.length===1?qtyOf(ing,f):null;
    ids.forEach(id=>{const c=casa||menu.productos[id].seccion===CASA;const key=(c?'h:':'p:')+id;const o=acc[key]||(acc[key]={id,casa:c,q:0,usos:[]});
      if(q!=null)o.q+=q;if(uso&&!o.usos.includes(uso))o.usos.push(uso)})};
  Object.keys(menu.recetas).forEach(rid=>{
    if(!platosDe(rid).length)return;const raw=rawRaciones(rid);if(raw<=0)return;
    const f=raw/(Number(menu.recetas[rid].raciones)||1),casa=esCasa(rid);
    menu.recetas[rid].ingredientes.forEach(g=>add(g,f,casa,corto(rid)))});
  menu.dias.forEach(d=>MEALS.forEach(([k])=>{const p=d[k];if(!p||!Array.isArray(p.extras))return;
    const base=p.para.length,cur=paraOf(d,k).length;if(!cur)return;
    p.extras.forEach(g=>add(g,base?cur/base:cur,!!p.desde_casa,p.receta?corto(p.receta):p.titulo))}));
  const fijos=[];
  (menu.compra_fija||[]).forEach((x,i)=>{if(!x)return;
    if(x.producto!=null)add(x,1,false,x.uso||'');else if(x.texto)fijos.push({sec:x.seccion||CASA,key:'f:'+i,label:x.texto,sub:x.nota||''})});
  const out={};const push=(sec,it)=>(out[sec]||(out[sec]=[])).push(it);
  Object.keys(menu.productos).forEach(id=>['p:','h:'].forEach(pre=>{const o=acc[pre+id];if(!o)return;const pr=menu.productos[id];
    push(o.casa?CASA:(pr.seccion||'Otros'),{key:pre+id,label:prodTxt(pr,o),sub:[o.casa?'':pr.nota,o.usos.join(' · ')].filter(Boolean).join(' — ')})}));
  fijos.forEach(x=>push(x.sec,x));
  const order=[...SECS,...Object.keys(out).filter(s=>!SECS.includes(s)&&s!==CASA),CASA];
  return order.filter(s=>out[s]&&out[s].length).map(s=>({seccion:s,items:out[s]}));
}
function compraSecs(){
  if(autoCompra())return compraCalc();
  return menu.compra.map((s,a)=>({seccion:s.seccion,items:(s.items||[]).map((t,b)=>({key:a+'|'+b,label:String(t),sub:''}))}));
}

/* ---------- ui helpers ---------- */
let toastT;
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),2600)}
function confirmDlg(text,ok,fn){
  const d=$('#dlg');
  d.innerHTML=`<p style="font-size:18px">${esc(text)}</p><div class="acts"><button class="btn" value="no">Cancelar</button><button class="btn danger" value="ok">${esc(ok)}</button></div>`;
  d.querySelectorAll('button').forEach(b=>b.onclick=()=>{d.close();if(b.value==='ok')fn()});
  if(d.showModal)d.showModal();else fn();
}
const ck=(group,key,on,label,sub)=>`<li class="${on?'done':''}"><label class="cl"><input type="checkbox" data-ck="${group}" data-k="${esc(key)}"${on?' checked':''}><span class="cb" aria-hidden="true">${TICK}</span><span class="tx">${label}${sub?`<em>${esc(sub)}</em>`:''}</span></label></li>`;

function tagLabel(d,k,t){
  if(t==='sobras'){const rid=d[k].receta;const o=rid&&platosDe(rid).find(([dd,kk])=>dd.fecha<d.fecha&&!dd[kk].etiquetas.includes('sobras'));
    return o?`Sobras del ${dayName(o[0]).toLowerCase()}`:'Sobras'}
  return TAGS[t]||t;
}
const tags=(d,k)=>d[k].etiquetas.map(t=>`<span class="tag t-${TAGS[t]?t:'otro'}">${esc(tagLabel(d,k,t))}</span>`).join('');
function chips(d,k){
  const cur=paraOf(d,k);const ids=[...new Set([...P.map(p=>p.id),...cur])];
  return `<div class="chips" role="group" aria-label="Quién come">${ids.map(id=>{const on=cur.includes(id);
    return `<button class="chip" aria-pressed="${on}" data-act="para" data-k="${esc(pkey(d,k))}" data-p="${esc(id)}">${on?'✓':'+'} ${esc(nameOf(id))}</button>`}).join('')}</div>`;
}
function card(d,k){
  const p=d[k],lbl=k==='comida'?'Comida':'Cena';
  if(!p)return `<article class="card ${k} libre"><div class="kh"><span class="kind">${lbl}</span></div><h2 class="ct">Sin planificar</h2></article>`;
  const r=p.receta&&menu.recetas[p.receta];
  const libre=!r||p.etiquetas.includes('libre');
  return `<article class="card ${k}${libre?' libre':''}">
    <div class="kh"><span class="kind">${lbl}</span>${tags(d,k)}</div>
    <h2 class="ct">${esc(p.titulo)}</h2>
    ${r?chips(d,k):''}
    ${p.nota?`<p class="nota">${esc(p.nota)}</p>`:''}
    ${r?`<p class="rep">${repTxt(reparto(d,k),r)}</p>`:''}
    ${r?`<button class="go" data-act="receta" data-r="${esc(p.receta)}">Ver receta <span>${esc(r.tiempo_min||'?')} min · ${racionesDe(p.receta)} rac.</span></button>`:''}
  </article>`;
}
function tareas(d,title){
  const items=d.preparar.map((t,i)=>ck('tareas',d.fecha+'|'+i,!!S.tareas[d.fecha+'|'+i],esc(t))).join('');
  const n=d.preparar.filter((t,i)=>S.tareas[d.fecha+'|'+i]).length;
  return `<section class="box"><h2>${title}${d.preparar.length?`<small>${n}/${d.preparar.length}</small>`:''}</h2>${items?`<ul class="ck">${items}</ul>`:'<p class="empty-note">Nada que preparar.</p>'}</section>`;
}

/* ---------- views ---------- */
let selDay=null;
function strip(cur,t){
  return `<div class="strip" role="group" aria-label="Días de la semana">${menu.dias.map(d=>`<button class="dd${d.fecha===cur?' on':''}${d.fecha===t?' today':''}" data-act="day" data-f="${esc(d.fecha)}" aria-pressed="${d.fecha===cur}" aria-label="${esc(dayName(d))} ${parse(d.fecha).getDate()}"><span>${esc(dayName(d).slice(0,3))}</span><b>${parse(d.fecha).getDate()}</b></button>`).join('')}</div>`;
}
function vHoy(){
  const t=today();
  if(selDay&&selDay!==t&&dayOf(selDay)){const d=dayOf(selDay);
    const rel=selDay<t?'Ya pasó':'Vista previa';
    return `<div class="head"><div><p class="sub">${longDate(d.fecha)} · ${rel}</p><h1>${esc(dayName(d))}</h1></div><button class="btn sm" data-act="day" data-f="">Volver a hoy</button></div>
    ${strip(d.fecha,t)}
    <div class="cards">${card(d,'comida')}${card(d,'cena')}</div>
    ${tareas(d,`El ${esc(dayName(d).toLowerCase())} toca preparar`)}`;
  }
  let d=dayOf(t),aviso='';
  const first=menu.dias[0],last=menu.dias[menu.dias.length-1];
  if(!d&&t<first.fecha){d=first;aviso=`El menú empieza el ${dayName(d).toLowerCase()} ${longDate(d.fecha)}. Te enseño ese día.`}
  if(!d){d=menu.dias.filter(x=>x.fecha<=t).pop()||last;
    return `<div class="head"><div><p class="sub">${esc(menu.semana.titulo||'')}</p><h1>La semana terminó</h1></div></div>
    <div class="alert">Este menú acabó el ${longDate(last.fecha)}. Pide a Claude el de esta semana y cárgalo en Ajustes.</div>
    <p style="margin-top:16px"><a class="btn pri" style="display:inline-flex;align-items:center;text-decoration:none" href="#ajustes">Cargar menú nuevo</a></p>`}
  const night=new Date().getHours()>=20&&!aviso;
  const tm=dayOf(addDays(d.fecha,1));
  return `<div class="head"><div><p class="sub">Hoy · ${longDate(d.fecha)}</p><h1>${esc(dayName(d))}</h1></div><span class="badge">Sin gluten</span></div>
  ${strip(d.fecha,t)}
  ${aviso?`<div class="alert">${esc(aviso)}</div>`:''}
  <div class="cards">${card(d,'comida')}${card(d,'cena')}</div>
  ${tareas(d,'Hoy toca preparar')}
  ${night&&tm?`<div class="night"><h3>Mañana, ${esc(dayName(tm).toLowerCase())}</h3><div class="cards" style="margin-top:0">${card(tm,'comida')}${card(tm,'cena')}</div>${tm.preparar.length?tareas(tm,'Mañana toca preparar'):''}</div>`:''}`;
}
function vSemana(){
  const t=today();
  const line=(d,k,l)=>{const p=d[k];
    if(!p)return `<div class="ln"><span class="lk ${k}">${l}</span><span class="lt libre">—</span></div>`;
    const r=p.receta&&menu.recetas[p.receta];
    return `<div class="ln"><span class="lk ${k}">${l}</span><div>${r?`<button class="lt" data-act="receta" data-r="${esc(p.receta)}">${esc(p.titulo)}</button>`:`<span class="lt libre">${esc(p.titulo)}</span>`}
      <div>${tags(d,k)}</div>${r?chips(d,k):''}</div></div>`};
  return `<p class="sub">Semana</p><h1>${esc(menu.semana.titulo||'Menú')}</h1>
  ${menu.notas.length?`<details class="notes"><summary>Notas de la semana</summary><ul>${menu.notas.map(n=>`<li>${esc(n)}</li>`).join('')}</ul></details>`:''}
  <ol class="week">${menu.dias.map(d=>`<li class="day${d.fecha===t?' today':''}" ${d.fecha===t?'id="hoy-dia"':''}>
    <div class="dh"><button class="dlink" data-act="day" data-f="${esc(d.fecha)}">${esc(dayName(d))}</button><span class="muted">${parse(d.fecha).getDate()}</span>${d.fecha===t?'<span class="tag">Hoy</span>':''}</div>
    ${MEALS.map(([k,l])=>line(d,k,l)).join('')}
    ${d.preparar.length?`<p class="prep">Preparar: ${esc(d.preparar.join(' · '))}</p>`:''}</li>`).join('')}</ol>`;
}
/* ---------- detalle de cocina ---------- */
const FUEGO={bajo:[1,'Fuego bajo'],'medio-bajo':[1.5,'Fuego medio-bajo'],medio:[2,'Fuego medio'],'medio-alto':[3,'Fuego medio-alto'],alto:[4,'Fuego alto']};
const BULB='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.5.9 1.1.9 1.8v.5h6V16c0-.7.3-1.3.9-1.8A6.5 6.5 0 0 0 12 2.5z"/></svg>';
const EYE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const PAN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="13" r="7"/><path d="M16.5 10.5 22 7"/></svg>';
const DEVICE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="4"/><circle cx="12" cy="13" r="4"/><path d="M8 7h.01M12 7h4"/></svg>';
const KNIFE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21 15 9l3 3c-3 4-8 7-15 9z"/><path d="m15 9 4.5-4.5a2.1 2.1 0 0 1 3 3L18 12"/></svg>';
function fuegoHtml(v){
  const f=FUEGO[v];if(!f)return'';const[l,t]=f;
  const bars=[0,1,2,3].map(i=>{const h=8+i*4,o=l>=i+1?1:l>i?.45:0;return `<rect x="${i*7}" y="${22-h}" width="5" height="${h}" rx="2" fill="currentColor" fill-opacity="${o||.18}"/>`}).join('');
  return `<span class="fx fuego"><svg viewBox="0 0 26 22" width="26" height="22" aria-hidden="true">${bars}</svg>${t}</span>`;
}
function pasoExtras(p,label){
  const m=[fuegoHtml(p.fuego),p.utensilio?`<span class="fx">${DEVICE}${esc(p.utensilio)}</span>`:''].filter(Boolean).join('');
  return `${m||p.temporizador_min?`<div class="pmeta">${m}${p.temporizador_min?`<button class="tbtn" data-act="timer" data-min="${+p.temporizador_min}" data-l="${esc(label)}">${CLOCK} ${+p.temporizador_min} min</button>`:''}</div>`:''}
  ${p.senal?`<p class="senal">${EYE}<span><b>Está listo cuando…</b> ${esc(p.senal)}</span></p>`:''}
  ${p.truco?`<p class="truco">${BULB}<span><b>Truco</b> ${esc(p.truco)}</span></p>`:''}`;
}
const corteNombre=id=>menu.glosario?.[id]?.nombre||String(id).replace(/-/g,' ');
const corteChip=id=>id?` <button type="button" class="corte" data-act="corte" data-c="${esc(id)}">${KNIFE}${esc(corteNombre(id).replace(/\s*\(.*\)$/,'').toLowerCase())}</button>`:'';
/* dibujos de los cortes (viewBox 0 0 160 100) */
const CUT_SVG={
  juliana:()=>Array.from({length:9},(_,i)=>`<rect x="${22+i*13}" y="${18+(i%3)*3}" width="5" height="62" rx="2" transform="rotate(${-8+i*2} ${24+i*13} 50)"/>`).join(''),
  tiras:()=>Array.from({length:5},(_,i)=>`<rect x="${26+i*24}" y="${16+(i%2)*4}" width="12" height="66" rx="3" transform="rotate(${-6+i*3} ${32+i*24} 50)"/>`).join(''),
  brunoise:()=>Array.from({length:40},(_,i)=>`<rect x="${30+(i%10)*10+(i*7%3)}" y="${28+Math.floor(i/10)*11+(i*5%3)}" width="5" height="5" rx="1"/>`).join(''),
  'dados-pequenos':()=>Array.from({length:18},(_,i)=>`<rect x="${30+(i%6)*17+(i*7%4)}" y="${24+Math.floor(i/6)*18+(i*3%4)}" width="10" height="10" rx="2"/>`).join(''),
  dados:()=>Array.from({length:8},(_,i)=>`<rect x="${26+(i%4)*28+(i*5%5)}" y="${22+Math.floor(i/4)*30+(i*3%5)}" width="20" height="20" rx="3"/>`).join(''),
  'rodajas-finas':()=>Array.from({length:6},(_,i)=>`<ellipse cx="${32+i*19}" cy="50" rx="6" ry="24"/>`).join(''),
  laminas:()=>Array.from({length:6},(_,i)=>`<path d="M${30+i*20} 72c-9-14-9-30 0-44 9 14 9 30 0 44z" transform="rotate(${-12+i*5} ${30+i*20} 50)"/>`).join(''),
  arbolitos:()=>[[42,0.9],[80,1.1],[120,0.95]].map(([x,s])=>`<g transform="translate(${x} 52) scale(${s})"><path d="M-5 30 -3 4h6l2 26z"/><path d="M-16 4a9 9 0 0 1 2-15 10 10 0 0 1 14-9 10 10 0 0 1 14 9 9 9 0 0 1 2 15z"/></g>`).join(''),
  rallado:()=>Array.from({length:22},(_,i)=>`<path d="M${30+(i*37%100)} ${30+(i*23%40)}q4 -5 9 -1" fill="none"/>`).join(''),
  espaguetis:()=>Array.from({length:5},(_,i)=>`<path d="M14 ${26+i*12}c20-14 30 14 50 0s30 14 50 0 20 10 32 4" fill="none"/>`).join(''),
  trozos:()=>['M30 30l22-6 8 18-14 14-18-6z','M74 24l24 4 2 22-20 6-10-14z','M112 30l20-2 6 20-16 12-14-12z','M50 62l20 2 4 16-18 6-12-10z','M92 64l22-2 6 18-20 6z'].map(d=>`<path d="${d}"/>`).join(''),
  picado:()=>Array.from({length:30},(_,i)=>`<path d="M0 0l${4+i%3} -1l-1 ${3+i%2}z" transform="translate(${Math.round(26+((i*.618034)%1)*106)} ${Math.round(22+(((i+1)*.4142136)%1)*56)}) rotate(${(i*67)%360})"/>`).join(''),
};
function corteSvg(id){
  const f=CUT_SVG[id];
  return `<svg class="cutsvg" viewBox="0 0 160 100" role="img" aria-label="Dibujo: ${esc(corteNombre(id))}"><g fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${f?f():''}</g>${f?'':`<g transform="translate(56 26) scale(2)" color="currentColor">${KNIFE.replace('<svg','<svg width="24" height="24"')}</g>`}</svg>`;
}
function sheet(html){
  const d=$('#dlg');d.innerHTML=`${html}<div class="acts"><button class="btn pri" value="ok">Entendido</button></div>`;
  d.querySelector('[value=ok]').onclick=()=>d.close();if(d.showModal)d.showModal();
}
function verCorte(id){
  const g=menu.glosario?.[id];
  sheet(`<p class="sub">Glosario de cortes</p><h2 class="sh">${esc(corteNombre(id))}</h2>${corteSvg(id)}<p style="font-size:18px">${esc(g?.descripcion||'Sin descripción en el glosario de este menú.')}</p>`);
}
function cocinaHtml(){
  const c=menu.cocina||{};const eq=c.equipo||[],sin=c.sin||[],tr=c.trucos_generales||[];
  if(!eq.length&&!sin.length&&!tr.length)return'<p class="muted">Este menú no trae información de tu cocina.</p>';
  return `${eq.length?`<h3 class="h3">Tu equipo</h3><div class="uts">${eq.map(x=>`<span class="ut">${PAN}${esc(x)}</span>`).join('')}</div>`:''}
  ${sin.length?`<p class="tnote">Sin ${sin.map(x=>esc(x).toLowerCase()).join(', ')}: las recetas no lo usan.</p>`:''}
  ${tr.length?`<h3 class="h3">Trucos generales</h3>${tr.map(t=>`<p class="truco">${BULB}<span>${esc(t)}</span></p>`).join('')}`:''}`;
}

let rid=null;
function vReceta(){
  const r=menu.recetas[rid];if(!r)return vHoy();
  const n=racionesDe(rid),f=n/(Number(r.raciones)||1);
  const pl=platosDe(rid);
  const tn=f>=1.4?'Con más cantidad, cuenta unos minutos más en los pasos de cocción.':f<=.7?'Con menos cantidad, vigila: puede estar antes de tiempo.':'';
  const ings=r.ingredientes.map((g,i)=>ck('ing',rid+'|'+i,!!S.ing[rid+'|'+i],ingTxt(g,f)+corteChip(g.corte),[g.preparacion,g.nota].filter(Boolean).join(' · '))).join('');
  const ut=Array.isArray(r.utensilios)?r.utensilios:[],mise=Array.isArray(r.mise_en_place)?r.mise_en_place:[];
  return `<button class="back" data-act="back">‹ Volver</button>
  <h1 style="font-size:34px">${esc(r.titulo)}</h1>
  <div class="meta"><span class="tag">${esc(r.tiempo_min||'?')} min</span>${r.kcal_racion?`<span class="tag">≈ ${esc(r.kcal_racion)} kcal/ración</span>`:''}<span class="badge">Sin gluten</span></div>
  ${r.kcal_nota?`<p class="tnote">${esc(r.kcal_nota)}. Las kcal son aproximadas.</p>`:''}
  ${ut.length||menu.cocina?`<div class="uts">${ut.map(x=>`<span class="ut">${PAN}${esc(x)}</span>`).join('')}${menu.cocina?`<button class="ut link" data-act="micocina">${BULB}Mi cocina</button>`:''}</div>`:''}
  <div class="srv"><div class="lab">Raciones<small>La receta base es para ${esc(r.raciones)}</small></div>
    <div class="stp"><button data-act="srv" data-d="-1" aria-label="Una ración menos"${rawRaciones(rid)<=1?' disabled':''}>−</button><output aria-live="polite">${n}</output><button data-act="srv" data-d="1" aria-label="Una ración más">+</button></div></div>
  ${tn?`<p class="tnote">${tn}</p>`:''}
  ${pl.length?`<section class="box"><h2>Para quién</h2><div class="who">${pl.map(([d,k])=>`<div class="w"><b>${esc(dayName(d))} · ${k==='comida'?'Comida':'Cena'}</b>${chips(d,k)}<p class="rep">${repTxt(reparto(d,k),r)}</p></div>`).join('')}</div></section>`:''}
  <section class="box"><h2>Ingredientes<small><button class="btn sm" data-act="clearing" style="min-height:36px">Desmarcar</button></small></h2><ul class="ck">${ings}</ul></section>
  ${mise.length?`<section class="box"><h2>Antes de empezar</h2><ul class="ck">${mise.map((t,i)=>ck('mise',rid+'|'+i,!!S.mise[rid+'|'+i],esc(t))).join('')}</ul></section>`:''}
  <section class="box"><h2>Pasos</h2><ol class="steps">${r.pasos.map((p,i)=>`<li><div>${esc(p.texto)}${pasoExtras(p,r.titulo+' · paso '+(i+1))}</div></li>`).join('')}</ol></section>
  ${r.notas?`<section class="box"><h2>Notas</h2><p class="empty-note" style="color:inherit">${esc(r.notas)}</p></section>`:''}
  ${chefOk?`<p style="margin-top:16px"><button class="btn" data-act="askchef">Pregunta al Chef sobre esta receta</button></p>`:''}
  <div class="cookbar"><button class="btn pri" data-act="cook">Modo cocina</button></div>`;
}
function vCompra(){
  const secs=compraSecs(),auto=autoCompra();
  const all=secs.flatMap(s=>s.items.map(it=>it.key));
  const done=all.filter(k=>S.compra[k]).length;
  return `<p class="sub">${esc(menu.semana.titulo||'')}</p><h1>Compra</h1>
  ${auto?'<p class="tnote" style="margin-top:4px">Se recalcula sola según quién come cada plato.</p>':''}
  <div class="prog"><i style="width:${all.length?done/all.length*100:0}%"></i></div>
  <div class="row"><b style="margin-right:auto">${done} de ${all.length}</b>
   <button class="btn sm" data-act="hidecompra" aria-pressed="${S.hideCompra}">${S.hideCompra?'Ver todo':'Ocultar marcado'}</button>
   <button class="btn sm" data-act="resetcompra">Reiniciar</button></div>
  <div class="${S.hideCompra?'hidechk':''}">${secs.map(s=>{const it=s.items;const n=it.filter(x=>S.compra[x.key]).length;
    return `<section class="box${n===it.length&&it.length?' all':''}"><h2>${esc(s.seccion)}<small>${n}/${it.length}</small></h2><ul class="ck">${it.map(x=>ck('compra',x.key,!!S.compra[x.key],esc(x.label),x.sub)).join('')}</ul></section>`}).join('')}</div>
  ${S.hideCompra&&done===all.length&&all.length?'<p class="ok" style="text-align:center;font-size:20px;margin-top:30px">¡Todo comprado!</p>':''}`;
}
function vAjustes(){
  const sumR=['desayuno','comida','merienda','cena'].reduce((a,k)=>a+(+R[k]||0),0);
  return `<p class="sub">Ajustes</p><h1>Personas y menú</h1>
  <section class="box"><h2>Personas</h2>
   ${P.map(p=>{const c=calc(p);return `<div class="pl"><div><b>${esc(p.nombre)}</b><small>${c?`Objetivo ≈ ${big(c.target)} kcal/día · ${esc(OBJ[c.obj][0].split(' (')[0])}`:'Completa su perfil para calcular su ración'}${p.restricciones?` · ${esc(p.restricciones)}`:''}</small></div>
     <div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-act="editp" data-p="${esc(p.id)}">Editar</button><button class="btn sm" data-act="delp" data-p="${esc(p.id)}" aria-label="Borrar ${esc(p.nombre)}">Borrar</button></div></div>`}).join('')}
   <div class="pad" style="padding-top:12px"><button class="btn" data-act="editp" data-p="">Añadir persona</button>
   <p class="disc">Son estimaciones orientativas, no sustituyen a un dietista-nutricionista. Los datos de los perfiles se guardan solo en este móvil.</p></div></section>
  <section class="box"><h2>Reparto por comidas<small>${sumR} %</small></h2><div class="pad"><div class="grid2">
   ${[['desayuno','Desayuno'],['comida','Comida'],['merienda','Merienda'],['cena','Cena']].map(([k,l])=>`<label class="field"><span>${l} (%)</span><input type="number" inputmode="numeric" min="0" max="60" step="5" data-rep="${k}" value="${esc(R[k])}"></label>`).join('')}
   </div><p class="disc">La ración de cada plato se reparte según el objetivo de cada persona para esa comida.</p></div></section>
  ${menu.cocina?`<section class="box"><h2>Mi cocina</h2><div class="pad">${cocinaHtml()}</div></section>`:''}
  <section class="box"><h2>Cargar menú</h2><div class="pad">
   <p class="sub">Ahora: ${esc(menu.semana.titulo||'')} (${longDate(menu.semana.inicio)} – ${longDate(menu.semana.fin)})</p>
   <label class="field"><span>Pega el JSON del menú nuevo</span><textarea id="json" spellcheck="false" placeholder='{"semana": …}'></textarea></label>
   <div class="row" style="margin-top:12px"><button class="btn pri" data-act="load">Cargar</button><label class="btn file">Subir archivo<input type="file" id="file" accept=".json,application/json"></label><button class="btn" data-act="copyjson">Copiar el actual</button></div>
   <div id="loadmsg"></div>
   <p class="disc">Al cargar, se reinician la lista de la compra, las tareas y los cambios de quién come.</p>
   <p style="margin-top:12px"><button class="btn sm" data-act="restore">Volver al menú de ejemplo</button></p></div></section>`;
}

/* ---------- El Chef ---------- */
let chefOk=false,chefWait=true,sample=null,chefBusy=null,chefCtx=null;
const SUG=['¿Qué hago hoy primero?','¿Con qué sustituyo las gambas?','¿Cuánto aguanta la crema en la nevera?','Viene una invitada a cenar, ¿qué ajusto?'];
function md(t){
  return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').split(/\n{2,}/).map(par=>{
    const ls=par.split('\n');
    if(ls.every(l=>/^\s*([-*•]|\d+\.)\s+/.test(l)))return `<ul>${ls.map(l=>`<li>${l.replace(/^\s*([-*•]|\d+\.)\s+/,'')}</li>`).join('')}</ul>`;
    return `<p>${ls.join('<br>')}</p>`}).join('');
}
function vChef(){
  if(!chefOk&&chefWait)return `<p class="sub">Tu ayudante de cocina</p><h1>El Chef</h1><p class="sub" style="margin-top:16px">Conectando…</p>`;
  if(!chefOk)return `<p class="sub">Tu ayudante de cocina</p><h1>El Chef</h1><div class="alert">El Chef funciona cuando abres la app dentro de Claude (claude.ai o la app de Claude). Aquí no está disponible.</div>`;
  return `<div class="head"><div><p class="sub">Tu ayudante de cocina</p><h1>El Chef</h1></div>${CH.length?'<button class="btn sm" data-act="chefclear">Nueva charla</button>':''}</div>
  ${chefCtx?`<p class="badge" style="margin-top:10px;background:var(--co-bg);color:var(--co)">Sobre: ${esc(menu.recetas[chefCtx]?.titulo||'')} <button data-act="chefctx" aria-label="Quitar receta" style="border:0;background:none;color:inherit;font-size:18px;min-height:32px">×</button></p>`:''}
  <div class="chat" id="chat">
   ${CH.length?'':`<div class="msg bot"><p>¡Hola! Soy El Chef. Conozco el menú de esta semana, las recetas y las raciones. Pregúntame dudas de cocina, sustituciones, cómo conservar algo o qué hacer si cambia el plan. Todo sin gluten.</p></div>
   <div class="sugs">${SUG.map(s=>`<button class="chip" data-act="sug" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}
   ${CH.map((m,i)=>`<div class="msg ${m.role==='user'?'me':'bot'}" ${i===CH.length-1?'id="lastmsg"':''}>${m.role==='user'?`<p>${esc(m.content)}</p>`:md(m.content)}</div>`).join('')}
  </div>
  <form class="ask" id="ask"><label class="sr" for="q">Tu pregunta</label><textarea id="q" rows="1" placeholder="Pregunta al Chef…" maxlength="1500"></textarea>
   ${chefBusy?'<button type="button" class="btn" data-act="chefstop">Parar</button>':'<button class="btn pri" type="submit">Enviar</button>'}</form>`;
}
function chefContext(){
  const t=today();
  const m={semana:menu.semana,notas:menu.notas,personas:menu.personas.map(p=>({id:p.id,nombre:nameOf(String(p.id))})),
    dias:menu.dias.map(d=>({fecha:d.fecha,nombre:dayName(d),preparar:d.preparar,
      comida:d.comida&&{...d.comida,para:paraOf(d,'comida')},cena:d.cena&&{...d.cena,para:paraOf(d,'cena')}})),
    recetas:Object.fromEntries(Object.entries(menu.recetas).map(([id,r])=>[id,{...r,raciones_actuales:racionesDe(id)}]))};
  return `Eres «El Chef», el ayudante de cocina de una app personal de menú semanal. Respondes en español de España, con tono cálido y práctico, frases cortas y sin rodeos. Usa listas cortas solo si ayudan. No uses emojis.
Contexto fijo:
- Dos personas que viven juntas en Madrid y comparten las cenas. Una es celíaca: TODO debe ser sin gluten. Si propones un producto que puede llevar gluten (caldos, embutidos, salsas, tortillas, especias mezcladas, tamari, cerveza, avena…), avisa de mirar la etiqueta.
- Las dos están en un déficit calórico moderado: cenas ligeras de un plato. No propongas dietas agresivas, ayunos ni recortes extremos. Las kcal son estimaciones aproximadas. Para dudas médicas o de nutrición clínica, recomienda a un dietista-nutricionista.
- Cocina sin horno: solo airfryer, olla express y sartén.
- Compran en Mercadona y la carne en una carnicería.
- Hoy es ${DOW[new Date().getDay()].toLowerCase()} ${longDate(t)} de ${new Date().getFullYear()}, ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}.
${chefCtx&&menu.recetas[chefCtx]?`- Ahora mismo la usuaria está mirando la receta «${menu.recetas[chefCtx].titulo}» (id ${chefCtx}).\n`:''}La app escala las raciones; «raciones_actuales» es lo que van a cocinar ahora. Si te piden cantidades, calcúlalas a partir de la receta y de esas raciones. No puedes cambiar nada en la app: si algo se cambia ahí (quién come, raciones), dile dónde tocar.
Menú de la semana (JSON):
${JSON.stringify(m)}`;
}
async function askChef(q){
  q=q.trim();if(!q||chefBusy||!sample)return;
  CH.push({role:'user',content:q},{role:'assistant',content:''});save();render();scrollChat();
  const hist=CH.slice(0,-1).slice(-14);
  if(hist[0].role!=='user')hist.shift();
  const input=hist.map((m,i)=>({role:m.role,content:i===0?chefContext()+'\n\nPregunta: '+m.content:m.content}));
  const ctrl=new AbortController();chefBusy=ctrl;render();scrollChat();
  const out=CH[CH.length-1];
  const paint=()=>{const el=$('#lastmsg');if(el)el.innerHTML=out.content?md(out.content):'<p class="muted">Pensando…</p>'};
  paint();
  try{
    const res=await sample(input,{signal:ctrl.signal,cache:false,onText:({text})=>{out.content=text;paint();scrollChat(true)}});
    out.content=res.text||out.content||'No he podido responder. Prueba otra vez.';
  }catch(e){
    if(e&&e.text)out.content=e.text;
    const why=e?.code==='not_granted'?'Sin permiso para preguntar a Claude. Acepta el aviso para usar El Chef.':e?.code==='rate_limited'?'Demasiadas preguntas seguidas. Espera un poco y vuelve a probar.':ctrl.signal.aborted?'':'No he podido responder. Prueba otra vez.';
    if(why)out.content=(out.content?out.content+'\n\n':'')+why;
    if(!out.content)out.content='(Parado)';
  }
  chefBusy=null;save();render();scrollChat();
}
function scrollChat(soft){const el=$('#lastmsg');if(el&&(!soft||innerHeight+scrollY>document.body.scrollHeight-260))el.scrollIntoView({block:'end',behavior:soft?'auto':'smooth'})}

/* ---------- timers ---------- */
let AC=null;
function audioOn(){try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}}
function beep(){if(!AC)return;try{const t0=AC.currentTime;for(let i=0;i<4;i++){const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=i%2?660:880;
  g.gain.setValueAtTime(.0001,t0+i*.35);g.gain.exponentialRampToValueAtTime(.35,t0+i*.35+.02);g.gain.exponentialRampToValueAtTime(.0001,t0+i*.35+.3);
  o.connect(g).connect(AC.destination);o.start(t0+i*.35);o.stop(t0+i*.35+.32)}}catch(e){}}
function startTimer(min,label){audioOn();T.push({id:Date.now()+Math.random(),label,end:Date.now()+min*60000,alerted:false});save();dock();toast(`Temporizador: ${min} min`)}
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return `${Math.floor(s/60)}:${pad(s%60)}`};
function dock(){
  const el=$('#dock'),now=Date.now();
  document.body.classList.toggle('has-dock',T.length>0);
  el.innerHTML=T.map(t=>{const left=t.end-now;return left>0
    ?`<div class="tm"><span class="l">${esc(t.label)}</span><span class="r">${mmss(left)}</span><button data-act="tcancel" data-id="${t.id}" aria-label="Quitar temporizador">×</button></div>`
    :`<div class="tm done"><span class="l">¡Listo! ${esc(t.label)}</span><button data-act="tcancel" data-id="${t.id}">OK</button></div>`}).join('');
}
setInterval(()=>{if(!T.length)return;const now=Date.now();let ring=false;
  T.forEach(t=>{if(t.end<=now&&!t.alerted){t.alerted=true;ring=true}});
  if(ring){beep();try{navigator.vibrate&&navigator.vibrate([300,150,300,150,300])}catch(e){}save()}
  dock()},1000);

/* ---------- cook mode ---------- */
let cook=null,WL=null,wlMsg='';
async function wake(){
  try{if(!('wakeLock' in navigator))throw 0;WL=await navigator.wakeLock.request('screen');wlMsg='Pantalla siempre encendida';WL.addEventListener('release',()=>{WL=null})}
  catch(e){wlMsg='Aquí no puedo mantener la pantalla encendida'}
  paintCook();
}
function paintCook(){
  const el=$('#cook');if(!cook){el.classList.remove('on');el.innerHTML='';return}
  const r=menu.recetas[cook.rid],p=r.pasos[cook.i],n=r.pasos.length;
  el.classList.add('on');
  el.innerHTML=`<div class="top"><button class="btn sm" data-act="cookclose">Salir</button><span class="wl">${esc(wlMsg)}</span></div>
   <div class="body"><p class="n">${esc(r.titulo)} · Paso ${cook.i+1} de ${n}</p><p class="st">${esc(p.texto)}</p>
   ${pasoExtras(p,r.titulo+' · paso '+(cook.i+1))}</div>
   <div class="dots">${r.pasos.map((x,i)=>`<i class="${i===cook.i?'on':''}"></i>`).join('')}</div>
   <div class="nav2"><button class="btn" data-act="cookstep" data-d="-1"${cook.i===0?' disabled':''}>‹ Anterior</button>
   ${cook.i<n-1?'<button class="btn pri" data-act="cookstep" data-d="1">Siguiente ›</button>':'<button class="btn pri" data-act="cookclose">¡Terminado!</button>'}</div>`;
}
document.addEventListener('visibilitychange',()=>{if(cook&&document.visibilityState==='visible'&&!WL)wake()});

/* ---------- profile editor ---------- */
function editProfile(id){
  const p=id?person(id):{id:'p'+Date.now(),nombre:''};if(!p)return;
  const d=$('#dlg');
  const sel=(n,opts,v)=>`<select name="${n}">${opts.map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  d.innerHTML=`<form id="pf"><h2>${id?'Editar persona':'Nueva persona'}</h2>
   <label class="field"><span>Nombre</span><input name="nombre" required maxlength="30" value="${esc(p.nombre)}"></label>
   <div class="grid2"><label class="field"><span>Sexo</span>${sel('sexo',[['','—'],['mujer','Mujer'],['hombre','Hombre']],p.sexo||'')}</label>
   <label class="field"><span>Edad</span><input name="edad" type="number" inputmode="numeric" min="14" max="100" value="${esc(p.edad||'')}"></label>
   <label class="field"><span>Altura (cm)</span><input name="altura" type="number" inputmode="numeric" min="120" max="230" value="${esc(p.altura||'')}"></label>
   <label class="field"><span>Peso (kg)</span><input name="peso" type="number" inputmode="decimal" min="30" max="250" step="0.1" value="${esc(p.peso||'')}"></label></div>
   <label class="field"><span>Actividad</span>${sel('actividad',[['','—'],...Object.entries(ACT_L)],p.actividad||'')}</label>
   <div class="field"><span>Objetivo</span><div class="seg" id="objs">${Object.entries(OBJ).map(([k,[l]])=>`<label data-o="${k}"><input type="radio" name="objetivo" value="${k}"${(p.objetivo||'mantener')===k?' checked':''}>${esc(l)}</label>`).join('')}</div></div>
   <label class="field"><span>Restricciones</span><input name="restricciones" maxlength="80" placeholder="Por ejemplo, celiaquía" value="${esc(p.restricciones||'')}"></label>
   <div class="calc" id="calc"></div>
   <p class="disc">Son estimaciones orientativas, no sustituyen a un dietista-nutricionista. Se guardan solo en este móvil.</p>
   <div class="acts"><button type="button" class="btn" value="no">Cancelar</button><button class="btn pri" type="submit">Guardar</button></div></form>`;
  const f=$('#pf');
  const read=()=>{const o=Object.fromEntries(new FormData(f));['edad','altura','peso'].forEach(k=>o[k]=o[k]?+o[k]:'');return o};
  const upd=()=>{const o=read(),c=calc(o);
    f.querySelectorAll('#objs label').forEach(l=>{const off=c&&c.bloqueo&&l.dataset.o!=='mantener';l.classList.toggle('off',!!off);l.querySelector('input').disabled=!!off});
    if(c&&c.bloqueo)f.querySelector('input[value=mantener]').checked=true;
    $('#calc').innerHTML=c?`Gasto basal ≈ ${big(c.bmr)} kcal · Gasto diario ≈ ${big(c.tdee)} kcal · IMC ${fmt1(c.imc)}<br>Objetivo diario: <b>≈ ${big(c.target)} kcal</b>
      ${c.bloqueo?'<br>Con este IMC o edad, solo se puede elegir «Mantener».':''}${c.tope?`<br>Ajustado al mínimo seguro (${big(c.min)} kcal).`:''}${c.def&&c.def<OBJ[c.obj][1]?'<br>Déficit limitado al 20 % del gasto diario.':''}`
      :'Rellena sexo, edad, altura, peso y actividad para calcular su objetivo.'};
  f.addEventListener('input',upd);upd();
  f.querySelector('[value=no]').onclick=()=>d.close();
  f.onsubmit=e=>{e.preventDefault();const o=read();if(!String(o.nombre).trim())return;
    Object.assign(p,o,{nombre:String(o.nombre).trim()});const c=calc(p);if(c&&c.bloqueo)p.objetivo='mantener';
    if(!person(p.id))P.push(p);save();d.close();render();toast('Guardado')};
  d.showModal?d.showModal():null;
}

/* ---------- routing / render ---------- */
const VIEWS={hoy:vHoy,semana:vSemana,receta:vReceta,compra:vCompra,ajustes:vAjustes,chef:vChef};
let route='hoy',lastTab='hoy';
function readHash(){
  const h=decodeURIComponent(location.hash.slice(1));
  if(h.startsWith('receta-')&&menu.recetas[h.slice(7)]){route='receta';rid=h.slice(7)}
  else if(VIEWS[h]&&h!=='receta'){route=h;lastTab=h}
  else route='hoy';
  render(true);
}
function openRecipe(id){if(/^[A-Za-z0-9-]+$/.test(id))location.hash='receta-'+id;else{route='receta';rid=id;render(true)}}
function render(top){
  $('#view').innerHTML=VIEWS[route]();
  document.querySelectorAll('nav a').forEach(a=>{if(a.dataset.tab===(route==='receta'?lastTab:route))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  document.body.dataset.route=route;
  if(top){window.scrollTo(0,0);if(route==='semana'){const el=$('#hoy-dia');el&&el.scrollIntoView({block:'center'})}if(route==='chef')scrollChat()}
  dock();
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const tab=e.target.closest('nav a[data-tab=hoy]');if(tab){selDay=null;if(route==='hoy'){e.preventDefault();render(true)}return}
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='day'){selDay=b.dataset.f||null;if(route!=='hoy')location.hash='hoy';else render(true)}
  else if(a==='receta')openRecipe(b.dataset.r);
  else if(a==='back'){location.hash=lastTab}
  else if(a==='para'){const fk=fromKey(b.dataset.k);if(!fk)return;const[d,k]=fk;const id=b.dataset.p;
    const cur=[...paraOf(d,k)];const i=cur.indexOf(id);i>=0?cur.splice(i,1):cur.push(id);
    const orig=d[k].para;if(cur.length===orig.length&&cur.every(x=>orig.includes(x)))delete S.para[pkey(d,k)];else S.para[pkey(d,k)]=cur;
    save();render();const r=d[k].receta;const cp=autoCompra()?' · compra actualizada':'';
    if(r&&menu.recetas[r])toast(rawRaciones(r)<=0?`${menu.recetas[r].titulo}: nadie come${cp}`:`${menu.recetas[r].titulo}: ${racionesDe(r)} raciones${cp}`)}
  else if(a==='srv'){const d=+b.dataset.d;if(d<0&&rawRaciones(rid)<=1)return;S.extra[rid]=(S.extra[rid]||0)+d;save();render()}
  else if(a==='clearing'){Object.keys(S.ing).forEach(k=>{if(k.startsWith(rid+'|'))delete S.ing[k]});save();render()}
  else if(a==='corte'){e.preventDefault();verCorte(b.dataset.c)}
  else if(a==='micocina')sheet(`<p class="sub">Ajustes</p><h2 class="sh">Mi cocina</h2>${cocinaHtml()}`);
  else if(a==='timer')startTimer(+b.dataset.min,b.dataset.l);
  else if(a==='tcancel'){T=T.filter(t=>String(t.id)!==b.dataset.id);save();dock()}
  else if(a==='cook'){cook={rid,i:0};audioOn();wlMsg='';paintCook();wake()}
  else if(a==='cookstep'){cook.i=Math.max(0,Math.min(menu.recetas[cook.rid].pasos.length-1,cook.i+(+b.dataset.d)));paintCook()}
  else if(a==='cookclose'){cook=null;try{WL&&WL.release()}catch(x){}WL=null;paintCook()}
  else if(a==='hidecompra'){S.hideCompra=!S.hideCompra;save();render()}
  else if(a==='resetcompra')confirmDlg('¿Desmarcar toda la lista de la compra?','Reiniciar',()=>{S.compra={};save();render()});
  else if(a==='editp')editProfile(b.dataset.p);
  else if(a==='delp'){const p=person(b.dataset.p);p&&confirmDlg(`¿Borrar a ${p.nombre} y sus datos?`,'Borrar',()=>{P=P.filter(x=>x!==p);save();render()})}
  else if(a==='load')loadMenu($('#json').value);
  else if(a==='restore')confirmDlg('¿Volver al menú de ejemplo? Se reinician la compra y las tareas.','Volver',()=>applyMenu(clone(window.MENU_DEFAULT)));
  else if(a==='copyjson'){navigator.clipboard?.writeText(JSON.stringify(menu,null,2)).then(()=>toast('Menú copiado'),()=>toast('No se pudo copiar'))}
  else if(a==='sug')askChef(b.dataset.q);
  else if(a==='askchef'){chefCtx=rid;location.hash='chef'}
  else if(a==='chefctx'){chefCtx=null;render()}
  else if(a==='chefstop'){chefBusy&&chefBusy.abort()}
  else if(a==='chefclear')confirmDlg('¿Empezar una charla nueva? Se borra la conversación.','Borrar',()=>{CH=[];chefCtx=null;save();render()});
});
document.addEventListener('change',e=>{
  const x=e.target;
  if(x.dataset.ck){const g=S[x.dataset.ck];x.checked?g[x.dataset.k]=1:delete g[x.dataset.k];save();
    if(x.dataset.ck==='ing'||x.dataset.ck==='mise'){x.closest('li').classList.toggle('done',x.checked)}else render()}
  else if(x.dataset.rep){R[x.dataset.rep]=Math.max(0,Math.min(60,+x.value||0));save();render()}
  else if(x.id==='file'&&x.files[0]){const fr=new FileReader();fr.onload=()=>{$('#json').value=fr.result;loadMenu(fr.result)};fr.readAsText(x.files[0])}
});
document.addEventListener('submit',e=>{if(e.target.id==='ask'){e.preventDefault();const q=$('#q');const v=q.value;q.value='';askChef(v)}});
document.addEventListener('keydown',e=>{
  if(e.target.id==='q'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#ask').requestSubmit()}
  if(cook&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){cook.i=Math.max(0,Math.min(menu.recetas[cook.rid].pasos.length-1,cook.i+(e.key==='ArrowRight'?1:-1)));paintCook()}
  if(cook&&e.key==='Escape'){cook=null;paintCook()}
});
function loadMenu(txt){
  const msg=$('#loadmsg');let m;
  try{m=JSON.parse(txt)}catch(e){msg.innerHTML='<p class="err">No es un JSON válido. Revisa que lo hayas pegado entero.</p>';return}
  const er=validar(m);
  if(er.length){msg.innerHTML=`<div class="err">No se ha cargado:<ul>${er.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`;return}
  applyMenu(m);
}
function applyMenu(m){
  menu=normalize(m);LS.set('menu',menu);
  const keep=S.hideCompra;S=blank();S.hideCompra=keep;T=[];syncPeople();save();
  location.hash='hoy';render(true);toast(`Cargado: ${menu.semana.titulo||'menú nuevo'}`);
}
window.addEventListener('hashchange',readHash);
readHash();

/* ---------- capabilities & offline ---------- */
function findChef(n){
  if(window.claude&&typeof window.claude.use==='function'){
    window.claude.use('sample').then(s=>{if(s){sample=s;chefOk=true}chefWait=false;render()}).catch(()=>{chefWait=false;render()});
  }else if(n<40)setTimeout(()=>findChef(n+1),250);
  else{chefWait=false;if(route==='chef')render()}
}
findChef(0);
try{if('serviceWorker' in navigator&&window.top===window&&location.protocol==='https:'){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')r.update().catch(()=>{})})}).catch(()=>{});
  let done=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!done&&!cook){done=true;location.reload()}})}}catch(e){}
}
