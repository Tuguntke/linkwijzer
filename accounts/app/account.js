/* Linkwijzer met accounts: inloggen met een passkey, tegels versleutelen op het apparaat, en het venster Account.
   Laadt vóór het script van index.html en zet window.LW_ACCOUNT klaar.

   Sleutels: elk account heeft één willekeurige geheime sleutel (256 bits) waarmee de tegels worden versleuteld. Die sleutel gaat
   alleen versleuteld naar de server, met iets wat de server niet heeft: de passkey (PRF), een wachtwoordzin of de herstelcode. */
'use strict';
{
const T=window.LW_T,TAAL=window.LW_TAAL,EN=TAAL.nu==='en',LOC=EN?'en-GB':'nl-NL';
const enc=new TextEncoder(),dec=new TextDecoder();
const LSACC='linkwijzer-account',LS_TEGELS='startpagina-state',LS_ROND='linkwijzer-rondleiding';
const VOORWAARDEN='2026-12-31'; /* gelijk aan die in server/api.js */
const PAG=EN?{hand:'manual.html',voorw:'terms.html',priv:'privacy-en.html'}:{hand:'handleiding.html',voorw:'voorwaarden.html',priv:'privacy.html'};
const link=(p,t)=>`<a href="${PAG[p]}" target="_blank" rel="noopener">${T(t)}</a>`;
const PRF_ZOUT=enc.encode('linkwijzer-sleutel-v1'),RONDES=600000,MIN_ZIN=14;
const b64u=b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const vanB64u=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const START={v:1,themes:[{id:'voorbeelden',name:T('Voorbeelden'),tiles:EN?[
 {id:'v1',name:'BBC News',url:'https://www.bbc.com/news',color:'#b91c1c'},{id:'v2',name:'Google Maps',url:'https://www.google.com/maps',color:'#1f6fb2'},
 {id:'v3',name:'Wikipedia',url:'https://en.wikipedia.org/',color:'#374151'},{id:'v4',name:'9292',url:'https://9292.nl/en',color:'#0e7490'}]:[
 {id:'v1',name:'NOS',url:'https://nos.nl/',color:'#b91c1c'},{id:'v2',name:'Buienradar',url:'https://www.buienradar.nl/',color:'#1f6fb2'},
 {id:'v3',name:'Wikipedia',url:'https://nl.wikipedia.org/',color:'#374151'},{id:'v4',name:'9292',url:'https://9292.nl/',color:'#0e7490'}]}]};

/* ---------- versleutelen ---------- */
async function afgeleid(geheim,info,gebruik){const k=await crypto.subtle.importKey('raw',geheim,'HKDF',false,['deriveKey','deriveBits']);
 const p={name:'HKDF',hash:'SHA-256',salt:new Uint8Array(32),info:enc.encode('linkwijzer '+info)};
 return gebruik==='bits'?crypto.subtle.deriveBits(p,k,256):crypto.subtle.deriveKey(p,k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function uitZin(zin,zout,rondes){const k=await crypto.subtle.importKey('raw',enc.encode(zin.normalize('NFKC').trim()),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:zout,iterations:rondes},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function dicht(key,data,hoort){const iv=rnd(12);return{iv:b64u(iv),ct:b64u(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(hoort)},key,data))}}
const open_=(key,x,hoort)=>crypto.subtle.decrypt({name:'AES-GCM',iv:vanB64u(x.iv),additionalData:enc.encode(hoort)},key,vanB64u(x.ct));
const hoortSleutel=(acc,s)=>`sleutel|${acc}|${s.soort}|${s.ref||''}`,hoortKluis=acc=>'kluis|'+acc;
const kluisKey=ruw=>crypto.subtle.importKey('raw',ruw,'AES-GCM',false,['encrypt','decrypt']);
const verpak=async(key,ruw,acc,s)=>({...s,...await dicht(key,ruw,hoortSleutel(acc,s))});
const metPasskey=async(prf,ruw,acc,ref)=>verpak(await afgeleid(prf,'passkey'),ruw,acc,{soort:'passkey',ref,zout:''});
async function metZin(zin,ruw,acc){const z=rnd(16);return verpak(await uitZin(zin,z,RONDES),ruw,acc,{soort:'zin',ref:'',zout:RONDES+':'+b64u(z)})}
async function metHerstel(code,ruw,acc){const g=herstelBytes(code);return{sleutel:await verpak(await afgeleid(g,'herstel sleutel'),ruw,acc,{soort:'herstel',ref:'',zout:''}),herstel:await herstelInlog(code)}}
/* herstelcode: 160 willekeurige bits. Eén deel dient om in te loggen, een ander deel (blijft hier) om de sleutel te openen. */
const LETTERS='ABCDEFGHJKMNPQRSTVWXYZ0123456789';
const normHerstel=v=>v.toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
const nieuweHerstel=()=>[...rnd(32)].map(x=>LETTERS[x&31]).join('').replace(/(.{4})(?=.)/g,'$1-');
const herstelBytes=c=>enc.encode(normHerstel(c)),herstelInlog=async c=>b64u(await afgeleid(herstelBytes(c),'herstel inloggen','bits'));
const sleutelTegels=async(key,acc,data)=>dicht(key,enc.encode(JSON.stringify(data)),hoortKluis(acc));
const leesTegels=async(key,acc,k)=>JSON.parse(dec.decode(await open_(key,k,hoortKluis(acc))));

/* ---------- sleutel op dit apparaat: in IndexedDB, niet uit te lezen (alleen te gebruiken) ---------- */
function idb(doe){return new Promise((ok,nee)=>{const r=indexedDB.open('linkwijzer',1);r.onupgradeneeded=()=>r.result.createObjectStore('s');r.onerror=()=>nee(r.error);
 r.onsuccess=()=>{const t=r.result.transaction('s','readwrite'),q=doe(t.objectStore('s'));t.oncomplete=()=>{r.result.close();ok(q&&q.result)};t.onerror=()=>nee(t.error)}})}
const bewaar=x=>idb(s=>s.put(x,'sleutel')),haal=()=>idb(s=>s.get('sleutel'));
const wis=async()=>{for(const k of Object.keys(localStorage))if(k!==TAAL.opslag&&/^(startpagina|signpost|linkwijzer)-/.test(k))localStorage.removeItem(k);try{await idb(s=>s.clear())}catch(e){}};

/* ---------- server ---------- */
async function api(m,pad,body){let r;try{r=await fetch('/api/'+pad,{method:m,cache:'no-store',...(m==='GET'?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})})})}
 catch(e){const f=new Error(T('Geen verbinding. Probeer het later opnieuw.'));f.net=1;throw f}
 let j={};try{j=await r.json()}catch(e){}if(!r.ok){const f=new Error(T(j.fout||'Er ging iets mis op de server.',...(j.v||[])));f.status=r.status;f.data=j;f.auth=r.status===401;throw f}return j}

/* ---------- passkeys ---------- */
const uitPrf=c=>{const r=c.getClientExtensionResults().prf;return r&&r.results&&r.results.first?new Uint8Array(r.results.first):null};
const kan=()=>!!(window.PublicKeyCredential&&navigator.credentials&&crypto.subtle&&window.indexedDB);
const vraagtekst=e=>e.name==='NotAllowedError'?T('Geannuleerd, of er is geen passkey voor Linkwijzer gevonden. Gebruik op elk apparaat dezelfde wachtwoordbeheerder.'):e.name==='InvalidStateError'?T('Op dit apparaat staat al een passkey voor dit account.'):/^(NotSupported|Security|Constraint)Error$/.test(e.name)?T('Dit apparaat ondersteunt deze passkey niet.'):e.message||T('Er ging iets mis.');
async function maakPasskey(o,naam,al){const c=await navigator.credentials.create({publicKey:{rp:{id:o.rp,name:'Linkwijzer'},user:{id:enc.encode(o.account),name:naam,displayName:naam},challenge:vanB64u(o.vraag),
  pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],excludeCredentials:(al||[]).map(id=>({type:'public-key',id:vanB64u(id)})),
  authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},attestation:'none',timeout:180000,extensions:{prf:{eval:{first:PRF_ZOUT}}}}});
 const r=c.response,p=c.getClientExtensionResults().prf;
 return{id:b64u(c.rawId),prf:uitPrf(c),kanPrf:!!(p&&p.enabled),response:{id:b64u(c.rawId),rawId:b64u(c.rawId),type:c.type,clientExtensionResults:{},response:{clientDataJSON:b64u(r.clientDataJSON),attestationObject:b64u(r.attestationObject)}}}}
async function gebruikPasskey(vraag,rp,id){const c=await navigator.credentials.get({publicKey:{rpId:rp,challenge:vanB64u(vraag),userVerification:'required',timeout:180000,...(id?{allowCredentials:[{type:'public-key',id:vanB64u(id)}]}:{}),extensions:{prf:{eval:{first:PRF_ZOUT}}}}});
 const r=c.response;return{id:b64u(c.rawId),prf:uitPrf(c),response:{id:b64u(c.rawId),rawId:b64u(c.rawId),type:c.type,clientExtensionResults:{},response:{clientDataJSON:b64u(r.clientDataJSON),authenticatorData:b64u(r.authenticatorData),signature:b64u(r.signature),userHandle:r.userHandle?b64u(r.userHandle):undefined}}}}
/* wachtwoordbeheerder laten weten dat een passkey niet meer bestaat (als de browser dat kan) */
const vergeet=(rp,id)=>{try{PublicKeyCredential.signalUnknownCredential?.({rpId:rp,credentialId:id})?.catch?.(()=>{})}catch(e){}};
const passkeyNaam=()=>'Linkwijzer '+new Date().toLocaleDateString(LOC,{day:'numeric',month:'short',year:'numeric'});

/* ---------- venster ---------- */
const css=document.createElement('style');css.textContent=`
#dAcc{width:min(520px,calc(100vw - 24px))}#dAcc.vol{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;border:0;border-radius:0;padding:24px 16px}#dAcc.vol .in{max-width:480px;margin:0 auto}
#dAcc.vol::backdrop{background:var(--m-bg)}#dAcc .btn{min-height:44px;height:auto;padding:8px 16px}#dAcc .stapel{display:grid;gap:10px;margin:16px 0}#dAcc p{margin:8px 0}
#dAcc .code{font:700 18px/1.7 ui-monospace,monospace;letter-spacing:.04em;overflow-wrap:anywhere;padding:12px;border:1.5px dashed currentColor;border-radius:10px;user-select:all}
#dAcc ul.pk{list-style:none;padding:0;margin:8px 0}#dAcc ul.pk li{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:6px 0}#dAcc label.vink{display:flex;gap:10px;align-items:center;min-height:44px;font-weight:400}
#dAcc label.vink input{width:22px;height:22px;flex:none}#dAcc h3{margin:18px 0 4px;font-size:16px}#dAcc .bezig{opacity:.6}#dAcc h2:focus{outline:0}#dAcc .merk h2{margin:0}#dAcc .merk{display:flex;gap:10px;align-items:center}#dAcc .merk img{width:44px;height:44px}#dAcc .merk [data-taal]{margin-left:auto}
#dAcc a.btn{display:grid;place-items:center;text-decoration:none;text-align:center}#dAcc .btn[aria-pressed=true]{background:var(--m-primary-bg);border-color:var(--m-primary-bg);color:var(--m-primary-text)}#dAcc .kies{display:flex;gap:8px;margin:8px 0}#dAcc .kies .btn{flex:1}
#dAcc .qr{background:#fff;border-radius:12px;margin:12px auto;width:min(280px,100%)}#dAcc .qr svg{display:block;width:100%;height:auto}#dAcc ol{padding-left:22px;margin:12px 0}#dAcc ol li{margin:0 0 8px}
#dAcc .punten{display:flex;gap:6px;margin:0 0 12px}#dAcc .punten i{height:6px;flex:1;border-radius:3px;background:var(--m-line)}#dAcc .punten i.aan{background:var(--m-primary-bg)}`;
document.head.append(css);
let dlg,taal=null; /* taal: wat er gebeurt als iemand het venster sluit; null = mag dicht */
const $=s=>dlg.querySelector(s);
/* html is altijd vaste tekst uit dit bestand; gegevens komen er met textContent in */
function scherm(html,{vol=false,vast=vol}={}){
 if(!dlg){dlg=document.createElement('dialog');dlg.id='dAcc';document.body.append(dlg);
  dlg.addEventListener('cancel',e=>{if(taal)e.preventDefault()});dlg.addEventListener('close',()=>{if(taal)taal()})}
 taal=vast?()=>dlg.showModal():null;dlg.classList.toggle('vol',vol);
 dlg.innerHTML='<div class="in">'+html+'<p class="err" role="alert"></p></div>';TAAL.vertaal(dlg);dlg.setAttribute('aria-labelledby','accT');
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
 dlg.querySelectorAll('[data-dicht]').forEach(b=>b.onclick=sluit);
 const f=$('[autofocus]')||$('h2');if(f.tagName==='H2')f.tabIndex=-1;f.focus()}
function sluit(){taal=null;dlg.close()}
const fout=t=>{const e=$('.err');if(e)e.textContent=t||''};
/* knop met bezig-stand en foutmelding */
function knop(sel,doe){const b=$(sel);b.onclick=async()=>{fout('');const alle=[...dlg.querySelectorAll('button')];alle.forEach(x=>x.disabled=true);b.classList.add('bezig');
  try{await doe()}catch(e){fout(vraagtekst(e))}finally{alle.forEach(x=>x.disabled=false);b.classList.remove('bezig')}}}
/* veld + knop als formulier, zodat Enter werkt */
const enter=(veld,sel)=>$(veld).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$(sel).click()}});
const wacht=()=>{let ok,nee;const p=new Promise((a,b)=>{ok=a;nee=b});return{p,ok,nee}};
const gestopt=()=>Object.assign(new Error('Gestopt.'),{gestopt:1});
const TERUG='<button type="button" class="btn" id="terug">Terug</button>';

/* ---------- inloggen en openen ---------- */
async function inloggen(id){const o=await api('POST','inloggen/opties');const c=await gebruikPasskey(o.vraag,o.rp,id);
 try{return{...await api('POST','inloggen/klaar',{response:c.response}),prf:c.prf,passkey:c.id}}catch(e){if(e.data&&e.data.onbekend)vergeet(o.rp,c.id);throw e}}
/* haalt de geheime sleutel tevoorschijn: met de passkey, en anders met wachtwoordzin of herstelcode */
async function openSleutel(d,vol){
 const met=d.sleutels.find(s=>s.soort==='passkey'&&s.ref===d.passkey);
 if(d.prf&&met){try{return new Uint8Array(await open_(await afgeleid(d.prf,'passkey'),met,hoortSleutel(d.account,met)))}catch(e){}}
 const ruw=await vraagZin(d,vol);
 if(d.prf)try{await api('PUT','sleutels',{sleutel:await metPasskey(d.prf,ruw,d.account,d.passkey)})}catch(e){} /* volgende keer zonder wachtwoordzin */
 return ruw}
function vraagZin(d,vol){const zin=d.sleutels.find(s=>s.soort==='zin'),her=d.sleutels.find(s=>s.soort==='herstel'),w=wacht();
 scherm(`<h2 id="accT">Tegels openen</h2><p><span>Je bent ingelogd, maar deze passkey geeft op dit apparaat geen sleutel om je tegels te lezen.</span> <span>${zin?'Vul je wachtwoordzin of je herstelcode in.':'Vul je herstelcode in.'}</span></p>
 <label for="aZin">${zin?'Wachtwoordzin of herstelcode':'Herstelcode'}</label><input id="aZin" type="password" autocomplete="off" spellcheck="false" autofocus>
 <div class="row">${TERUG}<button type="button" class="btn solid" id="ok">Openen</button></div>`,{vol,vast:true});
 enter('#aZin','#ok');$('#terug').onclick=()=>w.nee(gestopt());
 knop('#ok',async()=>{const v=$('#aZin').value;if(!v.trim())throw new Error(T('Vul iets in.'));let r=null;
  if(normHerstel(v).length===32)try{r=await open_(await afgeleid(herstelBytes(v),'herstel sleutel'),her,hoortSleutel(d.account,her))}catch(e){}
  if(!r&&zin){const[n,z]=zin.zout.split(':');try{r=await open_(await uitZin(v,vanB64u(z),+n),zin,hoortSleutel(d.account,zin))}catch(e){}}
  if(!r)throw new Error(T('Dat klopt niet. Let op hoofdletters en spaties.'));w.ok(new Uint8Array(r))});
 return w.p}
/* op dit apparaat in gebruik nemen; daarna start de app opnieuw met de tegels uit het account */
async function inGebruik(d,ruw,nieuw){const key=await kluisKey(ruw),data=await leesTegels(key,d.account,d.kluis);
 await wis();await bewaar({account:d.account,key});localStorage.setItem(LSACC,d.account);localStorage.setItem(LS_TEGELS,JSON.stringify(data));if(nieuw)localStorage.setItem(LS_ROND,'1');taal=null;location.reload();await new Promise(()=>{})}

const KOP=()=>`<div class="merk"><img src="signpost.svg" alt=""><h2 id="accT">Linkwijzer</h2><button type="button" class="btn" data-taal="${EN?'nl':'en'}" lang="${EN?'nl':'en'}">${EN?'Nederlands':'English'}</button></div>`;
const VOET=()=>`<p class="hint">${link('hand','Handleiding')} · ${link('voorw','Algemene voorwaarden')} · ${link('priv','Privacy')}</p>`;
const taalKnop=()=>{const b=$('[data-taal]');b.onclick=()=>{if(uitnodiging)history.replaceState(null,'',location.pathname+'#uitnodiging='+uitnodiging);TAAL.kies(b.dataset.taal)}};
let uitnodiging='';
function welkom(melding,gewoon){
 if(!kan()){scherm(KOP()+'<p>Deze browser ondersteunt geen passkeys. Open deze pagina in een recente versie van Chrome, Edge, Safari of Firefox.</p>'+VOET(),{vol:true});taalKnop();return}
 const gast=uitnodiging&&!gewoon;
 scherm(KOP()+(gast?`<h3>Je bent uitgenodigd</h3><p>Met Linkwijzer heb je al je links op één plek, op al je apparaten. Het is gratis en zonder reclame. Je tegels worden op je eigen apparaat versleuteld; niemand anders kan ze lezen.</p>
 <p>Zo gaat het:</p><ol><li>Je maakt een passkey: inloggen met je vingerafdruk, gezicht of pincode.</li><li>Je bewaart een herstelcode, voor als je je passkey kwijtraakt.</li><li>Een korte rondleiding laat zien hoe je je eigen links toevoegt.</li></ol>
 <div class="stapel"><button type="button" class="btn solid" id="nieuw">Account maken</button><button type="button" class="btn" id="al">Ik heb al een account</button></div><p class="hint">Er is geen wachtwoord en we vragen geen naam of e-mailadres.</p>`
 :`<p>Al je links op één plek, op al je apparaten. Je tegels worden op je eigen apparaat versleuteld; niemand anders kan ze lezen.</p>
 <div class="stapel"><button type="button" class="btn solid" id="in">Inloggen met passkey</button><button type="button" class="btn" id="nieuw">Account maken</button><button type="button" class="btn" id="her">Herstelcode gebruiken</button></div>
 <p class="hint">Een passkey is inloggen met je vingerafdruk, gezicht of pincode. Er is geen wachtwoord en we vragen geen e-mailadres.</p>`)+VOET(),{vol:true});
 if(melding)fout(melding);taalKnop();$('#nieuw').onclick=maakAccount;
 if(gast){$('#al').onclick=()=>welkom('',true);return}
 knop('#in',async()=>{const d=await inloggen();try{await inGebruik(d,await openSleutel(d,true))}catch(e){if(e.gestopt)welkom();else throw e}});
 $('#her').onclick=metHerstelcode}

function maakAccount(){
 scherm(`<h2 id="accT">Account maken</h2><p>${uitnodiging?'Je uitnodigingscode is al ingevuld.':'Hiervoor heb je een uitnodigingscode nodig.'}</p><label for="aCode">Uitnodigingscode</label><input id="aCode" autocomplete="off" autocapitalize="characters" spellcheck="false"${uitnodiging?'':' autofocus'}>
 <p class="hint">Daarna vraagt je apparaat een passkey te maken. Bewaar die in de wachtwoordbeheerder die je op al je apparaten gebruikt, bijvoorbeeld Google Wachtwoordmanager of iCloud-sleutelhanger.</p>
 <label class="vink"><input type="checkbox" id="akk"><span>${T('Ik ga akkoord met de {0} en heb de {1} gelezen.',link('voorw','algemene voorwaarden'),link('priv','privacyverklaring'))}</span></label>
 <div class="row">${TERUG}<button type="button" class="btn solid" id="ok">Passkey maken</button></div>`,{vol:true});
 $('#aCode').value=uitnodiging;enter('#aCode','#ok');$('#terug').onclick=()=>welkom();
 knop('#ok',async()=>{const code=$('#aCode').value.trim();if(!code)throw new Error(T('Vul je uitnodigingscode in.'));if(!$('#akk').checked)throw new Error(T('Ga eerst akkoord met de voorwaarden.'));
  const o=await api('POST','registreren/opties',{code,voorwaarden:VOORWAARDEN}),p=await maakPasskey(o,passkeyNaam());
  try{
   let prf=p.prf;
   if(!prf&&p.kanPrf)prf=await tweedeTik(o.rp,p.id);
   const ruw=rnd(32),sleutels=[];
   if(prf)sleutels.push(await metPasskey(prf,ruw,o.account,p.id));else sleutels.push(await metZin(await kiesZin(true,true),ruw,o.account));
   const her=nieuweHerstel();await toonHerstel(her,true);
   const h=await metHerstel(her,ruw,o.account);sleutels.push(h.sleutel);
   const d=await api('POST','registreren/klaar',{code,voorwaarden:VOORWAARDEN,response:p.response,sleutels,herstel:h.herstel,kluis:await sleutelTegels(await kluisKey(ruw),o.account,START)});
   await inGebruik(d,ruw,true);
  }catch(e){if(e.net){welkom(T('Geen verbinding. Mogelijk is je account wel gemaakt: probeer in te loggen met je nieuwe passkey.'),true);return}vergeet(o.rp,p.id);if(e.gestopt)welkom();else{if($('#aCode'))throw e;welkom(vraagtekst(e))}}})}
/* sommige apparaten geven de sleutel pas bij inloggen, niet bij het maken; dat vraagt een tik van de gebruiker */
function tweedeTik(rp,id){const w=wacht();
 scherm(`<h2 id="accT">Nog één keer bevestigen</h2><p>De passkey is gemaakt. Bevestig hem nog één keer om je tegels te kunnen versleutelen.</p><div class="row"><button type="button" class="btn" id="zonder">Overslaan</button><button type="button" class="btn solid" id="ok">Bevestigen</button></div>`,{vol:dlg.classList.contains('vol'),vast:true});
 knop('#ok',async()=>w.ok((await gebruikPasskey(b64u(rnd(32)),rp,id)).prf));$('#zonder').onclick=()=>w.ok(null);return w.p}
function kiesZin(nodig,vol){const w=wacht();
 scherm(`<h2 id="accT">Wachtwoordzin kiezen</h2><p><span>${nodig?'Deze passkey kan je tegels niet zelf openen. Kies daarom een wachtwoordzin.':'Hiermee open je je tegels op een apparaat waar je passkey geen sleutel geeft.'}</span> <span>Je hebt hem alleen nodig op een nieuw apparaat.</span></p>
 <label for="z1">${T('Wachtwoordzin (minstens {0} tekens)',MIN_ZIN)}</label><input id="z1" type="password" autocomplete="new-password" autofocus><label for="z2">Nog een keer</label><input id="z2" type="password" autocomplete="new-password">
 <p class="hint">Neem vier of meer woorden die niets met elkaar te maken hebben. Niemand kan je wachtwoordzin voor je opzoeken.</p><div class="row">${TERUG}<button type="button" class="btn solid" id="ok">Verder</button></div>`,{vol,vast:true});
 enter('#z2','#ok');$('#terug').onclick=()=>w.nee(gestopt());
 knop('#ok',async()=>{const a=$('#z1').value.trim();if(a.length<MIN_ZIN)throw new Error(T('Gebruik minstens {0} tekens.',MIN_ZIN));if(new Set(a).size<6)throw new Error(T('Deze zin is te makkelijk te raden.'));if(a!==$('#z2').value.trim())throw new Error(T('De twee zinnen zijn niet gelijk.'));w.ok(a)});
 return w.p}
function toonHerstel(code,vol){const w=wacht();
 scherm(`<h2 id="accT">Bewaar je herstelcode</h2><p>Raak je je passkey kwijt, dan kom je alleen met deze code nog bij je tegels. <b>Wij kunnen hem niet opnieuw geven.</b> Bewaar hem buiten Linkwijzer, bijvoorbeeld op papier of in je wachtwoordbeheerder.</p>
 <p class="code"></p><div class="row"><button type="button" class="btn grow" id="kopie">Kopiëren</button><button type="button" class="btn" id="bestand">Bewaren als bestand</button></div>
 <label class="vink"><input type="checkbox" id="heb"> Ik heb de herstelcode bewaard</label><div class="row">${TERUG}<button type="button" class="btn solid" id="ok">Klaar</button></div>`,{vol,vast:true});
 $('.code').textContent=code;$('#terug').onclick=()=>w.nee(gestopt());
 $('#kopie').onclick=async()=>{try{await navigator.clipboard.writeText(code);$('#kopie').textContent=T('Gekopieerd')}catch(e){fout(T('Kopiëren lukt niet. Schrijf de code over.'))}};
 $('#bestand').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([T('Herstelcode voor Linkwijzer ({0})',location.host)+`\r\n\r\n${code}\r\n\r\n`+T('Wie deze code heeft, kan bij je tegels. Bewaar hem veilig.')+'\r\n'],{type:'text/plain'}));a.download=T('Linkwijzer herstelcode.txt');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};
 knop('#ok',async()=>{if(!$('#heb').checked)throw new Error(T('Bewaar de code eerst en zet dan het vinkje.'));w.ok()});return w.p}
function metHerstelcode(){
 scherm(`<h2 id="accT">Herstelcode gebruiken</h2><p>Vul de code in die je bij het maken van je account hebt bewaard.</p><label for="hCode">Herstelcode</label><input id="hCode" autocomplete="off" autocapitalize="characters" spellcheck="false" autofocus>
 <div class="row">${TERUG}<button type="button" class="btn solid" id="ok">Openen</button></div>`,{vol:true});
 enter('#hCode','#ok');$('#terug').onclick=()=>welkom();
 knop('#ok',async()=>{const code=$('#hCode').value;if(normHerstel(code).length!==32)throw new Error(T('De herstelcode heeft 32 tekens.'));
  const d=await api('POST','herstel',{herstel:await herstelInlog(code)}),h=d.sleutels.find(s=>s.soort==='herstel');
  const ruw=new Uint8Array(await open_(await afgeleid(herstelBytes(code),'herstel sleutel'),h,hoortSleutel(d.account,h)));
  scherm(`<h2 id="accT">Nieuwe passkey maken</h2><p>De code klopt. Maak nu een nieuwe passkey, zodat je voortaan weer gewoon kunt inloggen.</p><div class="row"><button type="button" class="btn" id="later">Later</button><button type="button" class="btn solid" id="ok">Passkey maken</button></div>`,{vol:true});
  knop('#later',()=>inGebruik(d,ruw));knop('#ok',async()=>{await passkeyErbij(ruw,d.account);await inGebruik(d,ruw)})})}
async function passkeyErbij(ruw,acc){const lijst=(await api('GET','account')).passkeys.map(p=>p.id),o=await api('POST','passkeys/opties'),p=await maakPasskey(o,passkeyNaam(),lijst);
 try{let prf=p.prf;if(!prf&&p.kanPrf)prf=await tweedeTik(o.rp,p.id);
  await api('POST','passkeys/klaar',{response:p.response,sleutel:prf?await metPasskey(prf,ruw,acc,p.id):null});return!!prf}catch(e){if(!e.net)vergeet(o.rp,p.id);throw e}}

/* ---------- venster Account ---------- */
let app=null,vers=null; /* vers: geheime sleutel, kort na opnieuw inloggen in het geheugen */
async function opnieuw(){if(vers&&vers.tot>Date.now())return vers.ruw;const d=await inloggen();
 if(d.account!==localStorage.getItem(LSACC))throw new Error(T('Deze passkey hoort bij een ander account. Log eerst uit.'));
 const ruw=await openSleutel(d,false);vers={ruw,tot:Date.now()+8*60e3};await bewaar({account:d.account,key:await kluisKey(ruw)});return ruw}
const datum=t=>new Date(t).toLocaleDateString(LOC,{day:'numeric',month:'short',year:'numeric'});
async function venster(melding){
 scherm('<h2 id="accT">Account</h2><p>Laden…</p><div class="row"><button type="button" class="btn" data-dicht>Sluiten</button></div>');
 let a;try{await sleutel();a=await api('GET','account')}catch(e){if(!e.auth){fout(e.message);return}
  scherm('<h2 id="accT">Je bent uitgelogd</h2><p>Log opnieuw in om je tegels te bewaren en bij te werken. Wijzigingen op dit apparaat blijven staan.</p><div class="row"><button type="button" class="btn" data-dicht>Later</button><button type="button" class="btn solid" id="ok">Inloggen met passkey</button></div>');
  knop('#ok',async()=>{vers=null;await opnieuw();sluit();await app.herlaad()});return}
 scherm(`<h2 id="accT">Account</h2><p class="hint">Je tegels worden op je apparaat versleuteld en dan pas opgeslagen.</p>
 ${a.beheer?'<h3>Iemand uitnodigen</h3><p class="hint">Een uitnodiging werkt één keer en is 14 dagen geldig. De ander scant de QR-code of opent de link, en maakt dan zelf een account.</p><button type="button" class="btn" id="nodig">Uitnodiging maken</button><div id="uit" hidden><div class="qr"></div><p id="uitT"></p><p class="code"></p><button type="button" class="btn" id="deel">Link delen</button></div>':''}
 <h3>Passkeys</h3><ul class="pk"></ul><p class="hint">Gebruik je op een ander apparaat een andere wachtwoordbeheerder? Voeg dan daar een passkey toe.</p><button type="button" class="btn" id="erbij">Passkey toevoegen</button>
 <h3>Reserve</h3><p class="hint">Passkey kwijt? Dan kom je alleen met je herstelcode weer binnen. Een wachtwoordzin opent je tegels als je passkey dat op een apparaat niet kan.</p><div class="stapel"><button type="button" class="btn" id="zin">${a.zin?'Wachtwoordzin wijzigen':'Wachtwoordzin instellen'}</button><button type="button" class="btn" id="hers">Nieuwe herstelcode</button></div>
 <h3>Uitloggen</h3><div class="stapel"><button type="button" class="btn" id="uitl">Uitloggen op dit apparaat</button><button type="button" class="btn" id="over">Uitloggen op alle apparaten</button><button type="button" class="btn warn" id="weg">Account verwijderen</button></div>
 <div class="row"><button type="button" class="btn solid" data-dicht>Sluiten</button></div>`);
 fout(melding||'');
 for(const p of a.passkeys){const li=document.createElement('li'),t=document.createElement('span'),b=document.createElement('button');t.textContent=T('Gemaakt {0}, laatst gebruikt {1}',datum(p.gemaakt),datum(p.gebruikt));b.type='button';b.className='btn';b.textContent=T('Verwijderen');b.setAttribute('aria-label',T('Passkey van {0} verwijderen',datum(p.gemaakt)));b.dataset.pk=p.id;b.hidden=a.passkeys.length<2;li.append(t,b);$('.pk').append(li);
  if(!b.hidden)b.onclick=()=>zeker(T('Passkey verwijderen?'),T('Andere apparaten worden uitgelogd. Verwijder de passkey daarna ook uit je wachtwoordbeheerder.'),T('Verwijderen'),async()=>{await opnieuw();await api('DELETE','passkeys',{id:p.id});vergeet(location.hostname,p.id);await venster(T('Passkey verwijderd.'))})}
 if(a.beheer)knop('#nodig',async()=>{const u=await api('POST','uitnodigingen'),adres=location.origin+'/#uitnodiging='+u.code;$('#uit').hidden=false;$('#uit .code').textContent=adres;$('#uitT').textContent=T('Laat de ander deze QR-code scannen met de camera van de telefoon. Geldig tot {0}. Deel hem alleen met die persoon: wie hem het eerst gebruikt, krijgt het account.',datum(u.verloopt));await tekenQr($('#uit .qr'),adres);$('#uit').scrollIntoView({block:'start'});
  $('#deel').onclick=async()=>{try{if(navigator.share)await navigator.share({title:'Linkwijzer',text:T('Uitnodiging voor Linkwijzer, geldig tot {0}.',datum(u.verloopt)),url:adres});else{await navigator.clipboard.writeText(adres);$('#deel').textContent=T('Gekopieerd')}}catch(e){if(e.name!=='AbortError')fout(T('Delen lukt niet. Kopieer de link hierboven.'))}}});
 const stap=doe=>async()=>{try{await doe()}catch(e){if(e.gestopt)await venster();else if($('#erbij'))throw e;else await venster(vraagtekst(e))}};
 knop('#erbij',stap(async()=>{const ruw=await opnieuw(),ok=await passkeyErbij(ruw,a.account);await venster(T(ok?'Passkey toegevoegd.':'Passkey toegevoegd. Hij kan je tegels niet zelf openen; stel ook een wachtwoordzin in.'))}));
 knop('#zin',stap(async()=>{const ruw=await opnieuw(),z=await kiesZin(false,false);await api('PUT','sleutels',{sleutel:await metZin(z,ruw,a.account)});await venster(T('Wachtwoordzin opgeslagen.'))}));
 knop('#hers',stap(async()=>{const ruw=await opnieuw(),code=nieuweHerstel();await toonHerstel(code,false);await api('PUT','sleutels',await metHerstel(code,ruw,a.account));await venster(T('Je nieuwe herstelcode werkt. De oude niet meer.'))}));
 const waarsch=()=>app.wijzigingOpen()?' '+T('Let op: je laatste wijzigingen zijn nog niet opgeslagen en gaan verloren.'):'';
 $('#uitl').onclick=()=>zeker(T('Uitloggen?'),T('Je tegels verdwijnen van dit apparaat en blijven in je account.')+waarsch(),T('Uitloggen'),()=>weg({}));
 $('#over').onclick=()=>zeker(T('Overal uitloggen?'),T('Op elk apparaat moet je daarna opnieuw inloggen. Op andere apparaten blijven de laatst geladen tegels zichtbaar tot je daar uitlogt.')+waarsch(),T('Overal uitloggen'),()=>weg({overal:true}));
 $('#weg').onclick=()=>zeker(T('Account verwijderen?'),T('Al je tegels en passkeys worden meteen en definitief van de server gewist. Maak eerst een back-up als je ze wilt houden.')+(a.beheer?' '+T('Je bent beheerder: daarna kan niemand meer uitnodigen.'):''),T('Definitief verwijderen'),async()=>{await opnieuw();await api('DELETE','account');a.passkeys.forEach(p=>vergeet(location.hostname,p.id));await opschonen()})}
function zeker(titel,tekst,ja,doe){scherm('<h2 id="accT"></h2><p id="zt"></p><div class="row"><button type="button" class="btn" id="nee">Annuleren</button><button type="button" class="btn warn" id="ja"></button></div>');
 $('h2').textContent=titel;$('#zt').textContent=tekst;$('#ja').textContent=ja;$('#nee').onclick=()=>venster();knop('#ja',async()=>{try{await doe()}catch(e){if(e.gestopt)await venster();else if($('#ja'))throw e;else await venster(vraagtekst(e))}})}
async function weg(b){try{await api('POST','uitloggen',b)}catch(e){if(!e.auth)throw e}await opschonen()}
async function opschonen(){await wis();taal=null;location.replace(location.pathname);await new Promise(()=>{})}

/* ---------- QR-code: op het apparaat zelf getekend, want in de link zit de uitnodiging ---------- */
let qrBezig;
const laadQr=()=>qrBezig||=new Promise((ok,nee)=>{const s=document.createElement('script');s.src='qrcode.js';s.onload=ok;s.onerror=()=>{qrBezig=null;s.remove();nee(new Error('qr'))};document.head.append(s)});
async function tekenQr(vak,tekst){
 try{await laadQr();const q=qrcode(0,'M');q.addData(tekst);q.make();const n=q.getModuleCount(),R=4;let d='';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))d+=`M${x+R} ${y+R}h1v1h-1z`;
  vak.innerHTML=`<svg viewBox="0 0 ${n+2*R} ${n+2*R}" role="img" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`;vak.firstChild.setAttribute('aria-label',T('QR-code met de uitnodiging'));vak.hidden=false}
 catch(e){vak.hidden=true;fout(T('De QR-code kon niet worden gemaakt. Deel de link.'))}}

/* ---------- rondleiding, help en voorwaarden ---------- */
const opIos=()=>/iPhone|iPad/.test(navigator.userAgent)||/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
const RONDLEIDING=()=>[
 ['Welkom bij Linkwijzer','<p>Dit zijn je tegels. Tik op een tegel en de site opent.</p><p>Er staan nu een paar voorbeelden. Die kun je straks wijzigen of verwijderen.</p>'],
 ['Links toevoegen en wijzigen','<p><b>Toevoegen:</b> tik op het lege vakje met de + en typ een adres of een zoekwoord.</p><p><b>Wijzigen of verwijderen:</b> houd een tegel lang ingedrukt. Op een computer: klik met rechts.</p><p><b>Groepen, tabbladen, back-up en je account:</b> kies het potlood naast de zoekbalk.</p>'],
 ['Zet Linkwijzer op je beginscherm',(opIos()?'<p>Tik in Safari op <b>Delen</b> en kies <b>Zet op beginscherm</b>. Open Linkwijzer daarna vanaf je beginscherm en log daar één keer in met je passkey.</p>':/Android/i.test(navigator.userAgent)?'<p>Open in Chrome het menu met de drie puntjes en kies <b>Toevoegen aan startscherm</b> of <b>App installeren</b>.</p>':'<p>In Chrome en Edge kun je Linkwijzer installeren via het pictogram rechts in de adresbalk. Of maak er een bladwijzer van.</p>')],
 ['Ook op je andere apparaten',`<p>${T('Open daar <b>{0}</b> en kies <b>Inloggen met passkey</b>. Je tegels staan er dan ook.',location.host)}</p><p>Lukt dat niet? Gebruik dan je herstelcode. Hulp vind je altijd onder het vraagteken naast de zoekbalk.</p>`]];
function rondleiding(i=0){const r=RONDLEIDING(),laatste=i===r.length-1;
 scherm(`<div class="punten" aria-hidden="true">${r.map((x,k)=>`<i${k<=i?' class="aan"':''}></i>`).join('')}</div><p class="hint">${T('Stap {0} van {1}',i+1,r.length)}</p><h2 id="accT">${r[i][0]}</h2>${r[i][1]}
 <div class="row">${laatste?'':'<button type="button" class="btn grow" id="over">Overslaan</button>'}${i?'<button type="button" class="btn" id="vorige">Vorige</button>':''}<button type="button" class="btn solid" id="ok">${laatste?'Eerste link toevoegen':'Volgende'}</button></div>${laatste?'<div class="row"><button type="button" class="btn" id="over">Klaar</button></div>':''}`);
 const klaar=()=>{localStorage.removeItem(LS_ROND);sluit()};
 $('#over').onclick=klaar;if(i)$('#vorige').onclick=()=>rondleiding(i-1);
 $('#ok').onclick=laatste?()=>{klaar();document.querySelector('#grid [data-slot]')?.click()}:()=>rondleiding(i+1)}
function help(){
 scherm(`<h2 id="accT">Help en taal</h2><div class="stapel"><a class="btn" href="${PAG.hand}" target="_blank" rel="noopener">Handleiding</a><button type="button" class="btn" id="rond">Rondleiding</button></div>
 <h3>Taal</h3><div class="kies" role="group"><button type="button" class="btn" data-taal="nl" lang="nl" aria-pressed="${!EN}">Nederlands</button><button type="button" class="btn" data-taal="en" lang="en" aria-pressed="${EN}">English</button></div>
 <p class="hint">${link('voorw','Algemene voorwaarden')} · ${link('priv','Privacy')}</p><div class="row"><button type="button" class="btn solid" data-dicht>Sluiten</button></div>`);
 $('#rond').onclick=()=>rondleiding();dlg.querySelectorAll('[data-taal]').forEach(b=>b.onclick=()=>TAAL.kies(b.dataset.taal))}
function helpKnop(){const b=document.createElement('button');b.type='button';b.id='helpBtn';b.className='btn icon';b.title=T('Help en taal');b.setAttribute('aria-label',b.title);b.innerHTML='<span class="ms" aria-hidden="true">&#xe887;</span>';b.onclick=help;document.getElementById('editBtn').after(b)}
/* gewijzigde voorwaarden: vragen om akkoord; 'Later' mag, dan komt de vraag bij de volgende keer openen terug */
let gevraagd=false;
function vraagVoorwaarden(versie){if(versie===VOORWAARDEN||gevraagd||document.querySelector('dialog[open]'))return;gevraagd=true;
 scherm(`<h2 id="accT">De voorwaarden zijn gewijzigd</h2><p>${T('Lees de {0} en geef aan of je akkoord gaat.',link('voorw','algemene voorwaarden'))}</p><p class="hint">Niet akkoord? Bewaar je tegels via Bewerken → Back-up en verwijder je account via Bewerken → Account.</p><div class="row"><button type="button" class="btn" data-dicht>Later</button><button type="button" class="btn solid" id="ok">Akkoord</button></div>`);
 knop('#ok',async()=>{await api('POST','voorwaarden',{versie:VOORWAARDEN});sluit()})}

/* ---------- aansluiting op de app (index.html) ---------- */
{const m=location.hash.match(/^#uitnodiging=([\w-]{8,80})$/);if(m){uitnodiging=m[1];history.replaceState(null,'',location.pathname)}}
const account=localStorage.getItem(LSACC);
async function sleutel(){const s=await haal();if(!s||s.account!==account)throw Object.assign(new Error(T('Je bent niet ingelogd.')),{auth:1});return s.key}
window.LW_ACCOUNT={
 ingelogd:!!account,
 start(a){app=a;if(!account)welkom();else{helpKnop();if(localStorage.getItem(LS_ROND))rondleiding();if(uitnodiging)a.melding(T('Je bent al ingelogd. De uitnodiging is niet gebruikt.'))}},
 open:()=>{venster()},
 async lees(){const key=await sleutel(),k=await api('GET','kluis');if(k.account!==account)throw Object.assign(new Error('Ander account.'),{auth:1});vraagVoorwaarden(k.voorwaarden);return{versie:k.versie,data:await leesTegels(key,account,k)}},
 /* geeft een antwoord in de vorm die de app van GitHub gewend is */
 async schrijf(data,versie){try{const r=await api('PUT','kluis',{account,versie,...await sleutelTegels(await sleutel(),account,data)});return{ok:true,status:200,json:async()=>({content:{sha:r.versie}})}}
  catch(e){if(e.net)throw e;return{ok:false,status:e.auth?401:e.status||500}}}};
}
