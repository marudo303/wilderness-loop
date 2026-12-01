/* Run with Node.js: node tests/phase1.cjs. No network; DOM & YouTube simulated. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'), read=p=>fs.readFileSync(path.join(root,p),'utf8');
const markup=read('player.html'), originalIds=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const scripts=[...markup.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
const checked=[];function check(name,condition){assert.ok(condition,name);checked.push(name);}
const store=new Map();
function open(edition){
  class Element{constructor(){this.value='';this.textContent='';this.innerHTML='';this.style={};this.dataset={};this.events={};const set=new Set();this.classList={add:k=>set.add(k),remove:k=>set.delete(k),contains:k=>set.has(k),toggle:(k,on)=>on?set.add(k):set.delete(k)};}addEventListener(k,fn){this.events[k]=fn}replaceChildren(...args){this.children=args}reset(){} scrollIntoView(){} }
  const elements=Object.fromEntries(originalIds.map(id=>[id,new Element()]));const queries=new Map();
  const query=s=>{if(/^#[\w-]+$/.test(s))return elements[s.slice(1)];if(!queries.has(s))queries.set(s,new Element());return queries.get(s)};
  const scheduled=[]; const loads=[];let player;const doc={getElementById:id=>elements[id]??null,querySelector:query,documentElement:new Element(),addEventListener(){}};
  const sandbox={document:doc,location:{search:'?edition='+edition,origin:'https://wilderness.test'},URL,URLSearchParams,Option:class {constructor(label,value){Object.assign(this,{label,value})}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},setTimeout:fn=>{scheduled.push(fn);return 1},clearTimeout(){},setInterval(){return 1},addEventListener(){},alert:x=>{throw Error(x)},confirm:()=>true};
  sandbox.window=sandbox;
  sandbox.YT={PlayerState:{ENDED:0,PLAYING:1,PAUSED:2},Player:class {constructor(id,o){this.o=o;this.t=0;this.state=2;player=this;scheduled.push(()=>o.events.onReady())}mute(){this.muted=true}loadVideoById(v){loads.push(v);this.t=v.startSeconds;this.state=1;scheduled.push(()=>this.o.events.onStateChange({data:1}))}getCurrentTime(){return this.t}getDuration(){return 40000}getPlayerState(){return this.state}playVideo(){this.state=1;this.o.events.onStateChange({data:1})}pauseVideo(){this.state=2;this.o.events.onStateChange({data:2})}stopVideo(){this.state=2}}};
  const context=vm.createContext(sandbox);for(const script of scripts)vm.runInContext(read(script),context,{filename:script});
  const flush=()=>{let n=0;while(scheduled.length){if(++n>50)throw Error('Loop in mock timers');scheduled.shift()()}};
  const click=id=>{elements[id].events.click({});flush()};
  return {sandbox,elements,query,loads,get player(){return player},flush,click,add(id,title,category){for(const [k,v] of Object.entries({'clip-url':id,'clip-title':title,'clip-category':category,'clip-start':'00:00','clip-end':'05:00'}))elements[k].value=v;elements['clip-form'].events.submit({preventDefault(){}});flush()}};
}
check('Zwei Editionslinks vorhanden',read('index.html').includes('edition=original')&&read('index.html').includes('edition=christmas'));
let a=open('original');let e=a.elements;
check('Original: 75 Clips, 64 Quellen, 10 Stunden',e.count.textContent===75&&e.duration.textContent==='10:00:00'&&new Set(a.sandbox.WL_ORIGINAL.defaultClips.map(c=>c.id)).size===64);
check('Original: fünf Kategorien und unveränderter Football-Test',Object.keys(a.sandbox.WL_EDITION.data.categories).length===5&&!e['football-test-btn'].classList.contains('hidden'));
a.click('btn-play');check('Original: Start mit Zeitmarken und stumm (Mock)',a.loads[0].videoId==='J7C2CuMd8hE'&&a.loads[0].endSeconds===840&&a.player.muted);
a.click('btn-next');check('Original: Clipwechsel (Mock)',a.loads[1].videoId==='3eC5r7xH_lw');
a.click('btn-good');check('Original: Bewertung nutzt bestehenden Speicherkey',JSON.parse(store.get('wilderness-loop-v21-reviews'))['3eC5r7xH_lw:0:360']==='good');
const old=a.sandbox.WL_ORIGINAL.defaultClips.slice(0,2).map(x=>({...x}));old[0].title='Persönlicher Originalclip';store.set('wilderness-loop-v2-clips',JSON.stringify(old));store.set('wilderness-loop-v2-settings',JSON.stringify({mode:'classic',loop:false}));
a=open('original');e=a.elements;check('Original: eigene Clips und Einstellungen übernommen',e.count.textContent===2&&e['clip-list'].innerHTML.includes('Persönlicher Originalclip')&&e['btn-loop'].textContent.includes('AUS'));
const orig=store.get('wilderness-loop-v2-clips');let w=open('christmas');e=w.elements;
check('Winter: recherchierter Standard 106 Clips / 78 Quellen / 10:23:59',e.count.textContent===106&&e.duration.textContent==='10:23:59'&&new Set(w.sandbox.WL_CHRISTMAS.defaultClips.map(c=>c.id)).size===78);
store.set('wilderness-loop-v3-christmas-clips','[]');w=open('christmas');e=w.elements;
check('Winter: leer und 11 Kategorien',e.count.textContent===0&&e['clip-category'].children.length===11);
check('Winter: eigener Theme-Selektor und kein Football-Test',w.sandbox.document.documentElement.dataset.edition==='christmas'&&e['football-test-btn'].classList.contains('hidden'));
w.click('btn-playlist-start');check('Winter: leere Bibliothek lädt kein YouTube',w.loads.length===0&&e.status.textContent.includes('zuerst'));
w.add('J7C2CuMd8hE','Test A','aurora');w.add('3eC5r7xH_lw','Test B','wildlife');check('Winter: Editor und getrennter Speicher',e.count.textContent===2&&JSON.parse(store.get('wilderness-loop-v3-christmas-clips')).length===2&&store.get('wilderness-loop-v2-clips')===orig);
w.click('btn-play');w.player.o.events.onError({data:150});w.flush();check('Winter: Fehler 150 überspringt Quelle ohne Football-Ersatz (Mock)',w.loads[1].videoId==='3eC5r7xH_lw');
w.click('btn-good');check('Winter: getrennte Bewertungen und Fehlerprotokoll',store.has('wilderness-loop-v3-christmas-reviews')&&store.has('wilderness-loop-v3-christmas-events'));
w=open('christmas');check('Winter: eigene Sammlung bleibt nach Neuladen',w.elements.count.textContent===2);
w.click('reset-btn');check('Winter: Reset betrifft nur eigene Sammlung',w.elements.count.textContent===106&&store.get('wilderness-loop-v2-clips')===orig);
check('Ungültige Edition fällt auf Original zurück',open('notreal').elements.count.textContent===2);
check('Alle verlinkten Skripte und CSS-Dateien existieren',[...markup.matchAll(/(?:src|href)="((?:js|playlists|themes)\/[^\"]+)"/g)].every(m=>fs.existsSync(path.join(root,m[1]))));
console.log(checked.map(x=>'PASS '+x).join('\n'));
