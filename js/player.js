
(() => {
  'use strict';
  const edition = window.WL_EDITION;
  const isOriginal = edition.id==='original';
  const {KEY,REVIEW_KEY,LOG_KEY,OLD_KEY,SETTINGS_KEY,OLD_SETTINGS_KEY} = edition.storage;
  const {categories,weights,defaultClips,previousDefaultV21,previousDefaultClips,candidateBackup,footballSources,footballSourceIds,oldSamples} = edition.data;
  const isTrial = c => !!candidateBackup[c.id] || (c.category==='football' && footballSourceIds.has(c.id));
  const byId = id => document.getElementById(id);
  function loadJSON(key, fallback) { try { if(!key)return fallback; const s=localStorage.getItem(key); return s ? JSON.parse(s) : fallback; } catch(e) { return fallback; } }
  function saneClips(data) {
    if (!Array.isArray(data)) return null;
    const res=[];
    for (const x of data.slice(0,500)) {
      if (!x || typeof x !== 'object') continue;
      const id = parseId(String(x.id || x.url || ''));
      const title = String(x.title || 'Unbenannter Clip').slice(0,100).trim();
      const start = Number(x.start), end=Number(x.end);
      if (!id || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > 43200 || !categories[x.category]) continue;
      res.push({id,title,category:x.category,start:Math.floor(start),end:Math.floor(end)});
    }
    return res;
  }
  // Bestehende eigene Sammlung aus V1 erhalten, die 6 Original-Testclips automatisch auf 10h hochstufen.
  const v2Saved = saneClips(loadJSON(KEY,null));
  const v1Saved = saneClips(loadJSON(OLD_KEY,null));
  const v1OnlySamples = v1Saved && v1Saved.length===6 && oldSamples.every((x,i)=>x.id===v1Saved[i].id);
  // Automatisch nur dann upgraden, wenn der bisherige Stand GENAU der V2.0-Standardliste entspricht.
  // Eigene Änderungen des Nutzers niemals überschreiben.
  const isOriginalV20 = isOriginal && !!v2Saved && JSON.stringify(v2Saved)===JSON.stringify(previousDefaultClips);
  const isOriginalV21 = isOriginal && !!v2Saved && JSON.stringify(v2Saved)===JSON.stringify(previousDefaultV21);
  const autoUpgrade = isOriginalV20 || isOriginalV21;
  const hasOwnCollection = !!v2Saved && !autoUpgrade;
  let clips = autoUpgrade ? defaultClips.map(x=>({...x})) : (v2Saved ?? ((v1Saved && !v1OnlySamples) ? v1Saved : defaultClips.map(x=>({...x}))));
  let settings = loadJSON(SETTINGS_KEY,loadJSON(OLD_SETTINGS_KEY,{ loop:true, mode:'classic' }));
  if (!settings || typeof settings !== 'object') settings = {loop:true,mode:'classic'};
  let mode = settings.mode === 'mix' ? 'mix' : 'classic', loop = settings.loop !== false;
  let enabled = new Set(Array.isArray(settings.categories) ? settings.categories.filter(k=>Object.hasOwn(categories,k)) : Object.keys(categories));
  if(!enabled.size) enabled = new Set(Object.keys(categories));
  let watchdogOn=settings.watchdog!==false, watchTime=0, watchProgress=null, failedRun=0, manualPause=false, failurePending=false;
  const sourceProbe={active:false, queue:[], index:0, results:[], token:0, began:0, first:null, awaiting:false};
  let tvTimer=null;
  let order=[], pos=0, player=null, playerReady=false, apiReady=false, currentlyPlaying=false, started=false, editIndex=-1, currentPlayItem=-1, timer=null, pendingStart=false, isCinema=false, switching=false;
  let activeClip=null, triedBackup=false, clipSwitchToken=0, videoDurationChecked=false, changingManually=false;
  // Merkt sich während dieser Browsersitzung Quellen, die bereits gesperrt sind.
  const blockedVideoIds = new Set();
  const playableVideoIds = new Set();
  let slotAttemptedIds = new Set(), natureFallbackUsed=false;
  const footballProbe = {active:false, index:0, results:[], timeout:null, began:0};
  let reviews = loadJSON(REVIEW_KEY,{});
  if (!reviews || typeof reviews!=='object' || Array.isArray(reviews)) reviews={};
  let events = loadJSON(LOG_KEY,[]);
  if (!Array.isArray(events))events=[];
  function addEvent(type,detail){
    events.push({timestamp:new Date().toISOString(),position:currentPlayItem+1,clipId:activeClip?.id||null,type,detail:String(detail).slice(0,200)});
    if(events.length>250)events=events.slice(-250);
    try{localStorage.setItem(LOG_KEY,JSON.stringify(events));}catch(e){}
  }
  function reviewKey(c){return c?`${c.id}:${c.start}:${c.end}`:'';}
  if(autoUpgrade){try{localStorage.setItem(KEY,JSON.stringify(clips));}catch(e){}}
  function save() { try { localStorage.setItem(KEY,JSON.stringify(clips)); localStorage.setItem(SETTINGS_KEY, JSON.stringify({mode,loop,categories:[...enabled],watchdog:watchdogOn})); } catch(e){status('Browser-Speicher nicht verfügbar. Bitte ein Backup exportieren.',true);} }
  function parseId(raw) {
    const v=raw.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    try {
      const url = new URL(v);
      if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)youtube-nocookie\.com$/.test(url.hostname.toLowerCase())) return null;
      const h=url.hostname.toLowerCase();
      let id;
      if (h.endsWith('youtu.be')) id=url.pathname.split('/').filter(Boolean)[0];
      else if (url.pathname === '/watch') id=url.searchParams.get('v');
      else id=url.pathname.split('/').filter(Boolean).at(-1);
      return /^[a-zA-Z0-9_-]{11}$/.test(id||'') ? id : null;
    } catch(e) { return null; }
  }
  function esc(s) { return String(s).replace(/[&<>"']/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  function fmt(sec) { sec = Math.max(0,Math.floor(Number(sec)||0)); const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60; return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`; }
  function toSeconds(v) { const t=v.trim(); if (!/^\d{1,4}(?::\d{1,2}){0,2}$/.test(t)) return NaN; const a=t.split(':').map(Number); if (a.length>1 && (a.at(-1)>=60 || (a.length===3 && a[1]>=60))) return NaN; return a.reduce((n,x)=>n*60+x,0); }
  function status(t,err=false){ byId('status').textContent=t; byId('status').classList.toggle('error',!!err); }
  function updateProgress(t=0, dur=0) { byId('elapsed').textContent=fmt(t);byId('total').textContent=fmt(dur);byId('meter').style.width= (dur ? Math.max(0,Math.min(100, t/dur*100)):0)+'%'; }
  function makeClassic() { return clips.map((_,i)=>i).filter(i=>enabled.has(clips[i].category)); }
  function makeMix() {
    // Weighted deficit scheduling without repeating any clip within a cycle.
    const remaining=makeClassic(), out=[], times={}, totalWeight=Object.keys(weights).filter(k=>remaining.some(i=>clips[i].category===k)).reduce((n,k)=>n+weights[k],0);
    let total=0,last=null,lastId=null;
    while(remaining.length){
      let choices=remaining.filter(i=>clips[i].category!==last && clips[i].id!==lastId);
      if(!choices.length) choices=remaining.filter(i=>clips[i].id!==lastId);
      if(!choices.length) choices=remaining;
      const deficit=i=>(times[clips[i].category]||0)/(total||1)-(weights[clips[i].category]||0)/(totalWeight||1);
      choices.sort((a,b)=>deficit(a)-deficit(b));const i=choices[0],c=clips[i],dur=c.end-c.start;
      remaining.splice(remaining.indexOf(i),1);out.push(i);times[c.category]=(times[c.category]||0)+dur;total+=dur;last=c.category;lastId=c.id;
    }
    return out;
  }
  function refreshOrder(){ order=mode==='mix'?makeMix():makeClassic(); pos=0; }
  function renderFilters(){
    const icons={wilderness:'wilderness',christmas:'christmas',aurora:'aurora',wildlife:'wildlife',trucking:'trucking',adventure:'adventure',sports:'sports',cabin:'cabin',railroads:'railroads',offroad:'offroad',forestry:'forestry',nature:'wilderness',logging:'forestry',trucks:'trucking',football:'football',western:'western'};
    const labels={christmas:'Nordic Christmas',adventure:'Schlittenhunde & Abenteuer'};
    byId('category-controls').innerHTML=Object.entries(categories).map(([k,label])=>`<button type="button" data-category="${k}" aria-pressed="${enabled.has(k)}"><img src="assets/icons/${icons[k]}.svg" alt=""><span>${esc(labels[k]||label.replace(/^\S+\s/,''))}</span></button>`).join('');
    const selected=makeClassic();byId('filter-summary').textContent=`${selected.length} von ${clips.length} Clips aktiv · ${fmt(selected.reduce((n,i)=>n+clips[i].end-clips[i].start,0))} Spielzeit`;
    byId('btn-watchdog').textContent='Watchdog: '+(watchdogOn?'AN':'AUS');byId('btn-watchdog').setAttribute?.('aria-pressed',String(watchdogOn));
  }
  function applyFilters(){if(sourceProbe.active||footballProbe.active){status('Bitte zuerst den Quellentest beenden.');return;}restartAfterChange();status('Kategorien gespeichert. START beginnt die gefilterte Wiedergabe.');}
  function current(){ return clips[order[pos]]; }
  function render() {
    renderFilters();
    byId('count').textContent=clips.length;byId('count-side').textContent=clips.length+' Clips';
    const dur=clips.reduce((s,c)=>s+c.end-c.start,0);byId('duration').textContent=fmt(dur);
    byId('btn-mode').textContent=mode==='mix'?'🔀 SMART MIX: AN':'🔀 SMART MIX: AUS';byId('btn-mode').classList.toggle('active',mode==='mix');
    byId('btn-loop').textContent=loop?'🔁 LOOP: AN':'🔁 LOOP: AUS';byId('btn-loop').classList.toggle('active',loop);
    const list=byId('clip-list');
    if(!clips.length){list.innerHTML='<div class="empty">Noch keine Clips vorhanden. Öffne den Editor, um einen YouTube-Link hinzuzufügen.</div>';return;}
    list.innerHTML=clips.map((c,i)=>`<div class="list-row ${i===currentPlayItem&&started?'playing':''}" data-index="${i}"><span class="ordinal">${String(i+1).padStart(2,'0')}</span><div><div class="clip-title">${esc(c.title)}${isTrial(c)?' <span title="Neue Quelle – noch nicht vollständig geprüft">🧪</span>':''}${reviews[reviewKey(c)]==='good'?' 👍':''}${reviews[reviewKey(c)]==='bad'?' 👎':''}</div><div class="clip-meta">${esc(categories[c.category])} · ${fmt(c.start)}–${fmt(c.end)} · ${fmt(c.end-c.start)}</div></div><div class="row-actions"><button type="button" class="iconbtn" data-act="watch" data-i="${i}" title="Clip abspielen" aria-label="Clip abspielen">▶</button><button type="button" class="iconbtn" data-act="edit" data-i="${i}" title="Bearbeiten" aria-label="Bearbeiten">✎</button><button type="button" class="iconbtn" data-act="up" data-i="${i}" title="Nach oben" aria-label="Nach oben">↑</button><button type="button" class="iconbtn" data-act="down" data-i="${i}" title="Nach unten" aria-label="Nach unten">↓</button><button type="button" class="iconbtn" data-act="delete" data-i="${i}" title="Entfernen" aria-label="Entfernen">×</button></div></div>`).join('');
  }
  function setButtons(){byId('btn-play').textContent=currentlyPlaying?'⏸ PAUSE':(started?'▶ WEITER':'▶ START');}
  function setCover(show){byId('cover').classList.toggle('hidden',!show);}
  function prepareApi() {
    if(window.YT && window.YT.Player) { createPlayer();return; }
    if(document.getElementById('yt-api-script')) return;
    const s=document.createElement('script');s.id='yt-api-script';s.src='https://www.youtube.com/iframe_api';s.async=true;s.onerror=()=>{pendingStart=false;if(sourceProbe.active)endSourceProbe(true);s.remove();status('Die YouTube-API konnte nicht geladen werden. Internetverbindung prüfen.',true);};document.head.appendChild(s);
  }
  window.onYouTubeIframeAPIReady = () => {apiReady=true;createPlayer();};
  function createPlayer() {
    if(player) return;
    apiReady=true;
    player = new YT.Player('yt-player', {
      width:'100%',height:'100%',
      playerVars:{playsinline:1,autoplay:0,controls:1,rel:0,disablekb:1,fs:1,iv_load_policy:3,origin:location.origin.startsWith('http')?location.origin:undefined},
      events:{
        onReady:()=> { playerReady=true;try {player.mute();} catch(e){} if(sourceProbe.active) playSourceProbe(); else if(footballProbe.active) playFootballProbe(); else if(pendingStart) playCurrent(); },
        onStateChange: e => {
          if(sourceProbe.active) return;
          if(footballProbe.active){
            if(e.data===YT.PlayerState.ENDED) finishFootballProbe(false,'Video vorzeitig beendet');
            return;
          }
          if(e.data===YT.PlayerState.ENDED){
            if(!started||failurePending||manualPause)return;
            // YouTube kann VOR dem gewählten Endpunkt stoppen (Quellvideo zu kurz).
            const where=(()=>{try{return player.getCurrentTime()}catch(e){return 0}})();
            if(activeClip && where < activeClip.end-2){handleBadClip('Video endet vor dem gewünschten Clipende ('+fmt(where)+' / '+fmt(activeClip.end)+')');}
            else {switching=false;advance();}
          } else if(e.data===YT.PlayerState.PLAYING){
            if(!started||failurePending||manualPause)return;
            if(activeClip) playableVideoIds.add(activeClip.id);
            manualPause=false;
            currentlyPlaying=true;switching=false;setButtons();
            status(triedBackup?'Ersatzquelle läuft.':(current()&&isTrial(current())?'🧪 Neue Videoquelle läuft – mit 👍/👎 bewerten.':'Wiedergabe läuft. Wechsel am Clipende.'));
          } else if(e.data===YT.PlayerState.PAUSED && !switching){manualPause=true;currentlyPlaying=false;setButtons();}
        },
        onError: e => {
          if(sourceProbe.active){finishSourceProbe(false,'YouTube-Fehler '+e.data);return;}
          if(footballProbe.active){finishFootballProbe(false,'YouTube-Fehler '+e.data);return;}
          if(!started)return;
          handleBadClip('YouTube-Fehler '+e.data);
        },
        onAutoplayBlocked:()=> {
          if(sourceProbe.active){finishSourceProbe(false,'Autoplay blockiert – nicht aussagekräftig');return;}
          if(footballProbe.active){finishFootballProbe(false,'Autoplay von Safari blockiert (Test nicht aussagekräftig)');return;}
          manualPause=true;currentlyPlaying=false;setButtons();status('iPadOS hat die automatische Wiedergabe gestoppt. Bitte auf WEITER tippen.',true);setCover(true);
        }
      }
    });
  }
  function actuallyLoadClip(c, isFallback=false) {
    activeClip=c;switching=true;currentlyPlaying=true;videoDurationChecked=false;manualPause=false;failurePending=false;watchTime=Date.now();watchProgress=null;
    clipSwitchToken++;
    byId('now-title').textContent=(isFallback?'↪ Ersatz: ':'')+c.title;
    byId('now-category').textContent=categories[c.category];
    updateProgress(0,c.end-c.start);setButtons();setCover(false);render();
    if(!playerReady || !player || typeof player.loadVideoById!=='function') {pendingStart=true;prepareApi();return;}
    try {
      player.mute();player.loadVideoById({videoId:c.id,startSeconds:c.start,endSeconds:c.end});
      status((isFallback?'Alte Ersatzquelle':'Clip '+(pos+1))+' wird geladen …');
    } catch(e){handleBadClip('Video konnte nicht geladen werden: '+e.message);}
  }
  // Video-Quellen wechseln, ohne die feste 6-Minuten-Football-Position zu verkürzen.
  function footballWindowFor(source, slotIndex){
    const offsets=[30,390,750,1110,1470];
    const st=offsets[Math.abs(slotIndex)%offsets.length];
    return {id:source.id, title:'↪ '+source.name, category:'football', start:st, end:st+360};
  }
  function nextFootballSource(){
    const remaining=footballSources.filter(s=>!slotAttemptedIds.has(s.id)&&!blockedVideoIds.has(s.id));
    if(!remaining.length)return null;
    const chosen=remaining[0];
    return footballWindowFor(chosen,currentPlayItem);
  }
  function tryFootballFallback(reason){
    const original=current();
    if(!isOriginal || !original || original.category!=='football')return false;
    const next=nextFootballSource();
    if(next){
      slotAttemptedIds.add(next.id);
      addEvent('fallback','Football-Quelle '+(activeClip?.id||'')+' fehlgeschlagen ('+reason+'); teste '+next.id);
      triedBackup=true;
      actuallyLoadClip(next,true);
      status('🏈 '+reason+' – nächste Football-Quelle wird probiert.',true);
      return true;
    }
    if(!natureFallbackUsed){
      natureFallbackUsed=true;
      // Dieser Montana-Film wurde vom Nutzer bereits erfolgreich abgespielt.
      const offset=(Math.max(0,currentPlayItem)%2)*360;
      const scenery={id:'J7C2CuMd8hE',title:'Montana – Naturersatz für gesperrten Football-Clip',category:'nature',start:offset,end:offset+360};
      addEvent('fallback','Alle bekannten Football-Quellen in diesem Versuch gesperrt; Montana als Naturersatz');
      actuallyLoadClip(scenery,true);
      status('⚠️ Keine Football-Quelle spielbar. Stattdessen 6 Minuten Montana.',true);
      return true;
    }
    return false;
  }
  function handleBadClip(reason) {
    if(!started||failurePending||manualPause)return;
    addEvent('problem',reason);
    if(activeClip && /YouTube-Fehler (?:100|101|150)\b/.test(reason)){
      blockedVideoIds.add(activeClip.id);
    }
    if(tryFootballFallback(reason))return;
    const alt=!triedBackup && current() && candidateBackup[current().id];
    if(alt){
      triedBackup=true;addEvent('fallback','Testquelle fehlgeschlagen. Ältere Videoquelle: '+alt.id);
      actuallyLoadClip({...alt},true);
      status('🟡 Testquelle problematisch: '+reason+'. Alte Quelle wird probiert.',true);
    } else {
      switching=false;currentlyPlaying=false;failurePending=true;failedRun++;addEvent('skip','Clip übersprungen');
      if(failedRun>=Math.max(1,order.length)){started=false;failurePending=false;refreshOrder();try{player?.stopVideo();}catch(e){}setCover(true);setButtons();status('Keine spielbare Quelle im aktuellen Durchlauf. Bitte Quellentest durchführen.',true);return;}
      status('⚠️ Clip nicht spielbar: '+reason+'. Weiter zum nächsten Clip.',true);
      const token=clipSwitchToken;
      setTimeout(()=>{if(token===clipSwitchToken && started)advance();},900);
    }
  }
  function playCurrent() {
    if(!clips.length) {status('Bitte zuerst einen Clip hinzufügen.',true);pendingStart=false;return;}
    if(!order.length) refreshOrder();
    const c=current();if(!c){pendingStart=false;status('Keine Clips in den aktiven Kategorien.',true);return;}
    currentPlayItem=order[pos];started=true;pendingStart=false;triedBackup=false;
    slotAttemptedIds=new Set();natureFallbackUsed=false;
    if(isOriginal && c.category==='football' && blockedVideoIds.has(c.id)){
      slotAttemptedIds.add(c.id);
      const alt=nextFootballSource();
      if(alt){slotAttemptedIds.add(alt.id);actuallyLoadClip(alt,true);return;}
      const original={id:'J7C2CuMd8hE',title:'Montana – Ersatzbild für Football',category:'nature',start:0,end:360};
      natureFallbackUsed=true;actuallyLoadClip(original,true);return;
    }
    if(c.category==='football')slotAttemptedIds.add(c.id);
    if(blockedVideoIds.has(c.id)){activeClip=c;failurePending=false;handleBadClip('Bereits gesperrte Quelle');return;}
    actuallyLoadClip(c);
  }
  // Kurzer praktischer Einbettungstest: YouTube-API auf dem iPad ist maßgeblich.
  function playFootballProbe(){
    if(!footballProbe.active)return;
    clearTimeout(footballProbe.timeout);
    const source=footballSources[footballProbe.index];
    if(!source){endFootballProbe();return;}
    const sample={id:source.id,title:'Test '+(footballProbe.index+1)+'/5 – '+source.name,category:'football',start:20,end:45};
    activeClip=sample; footballProbe.began=Date.now();
    byId('now-title').textContent=sample.title;
    byId('now-category').textContent='🏈 TEST';
    setCover(false);
    status('🏈 Prüfe '+(footballProbe.index+1)+'/5 – '+source.name+' (max. 18 s).');
    try{player.mute();player.loadVideoById({videoId:source.id,startSeconds:20,endSeconds:45});}
    catch(e){finishFootballProbe(false,'Player-Ladefehler: '+e.message);return;}
    footballProbe.timeout=setTimeout(()=>finishFootballProbe(false,'Keine nachgewiesene Wiedergabe innerhalb von 18 s'),18000);
  }
  function finishFootballProbe(passed,reason){
    if(!footballProbe.active)return;
    clearTimeout(footballProbe.timeout);
    const source=footballSources[footballProbe.index];
    if(passed)playableVideoIds.add(source.id);
    if(!passed && /Fehler (?:100|101|150)\b/.test(reason))blockedVideoIds.add(source.id);
    footballProbe.results.push({id:source.id,title:source.name,works:passed,detail:reason});
    addEvent('football-probe',(passed?'SPIELBAR: ':'NICHT BESTÄTIGT: ')+source.id+' – '+reason);
    footballProbe.index++;
    // Entfernt alte YouTube-Ereignisse soweit möglich vor dem nächsten Video.
    if(footballProbe.index<footballSources.length){
      setTimeout(()=>{if(footballProbe.active)playFootballProbe();},700);
    }else{endFootballProbe();}
  }
  function endFootballProbe(){
    if(!footballProbe.active)return;
    clearTimeout(footballProbe.timeout);
    footballProbe.active=false;
    const good=footballProbe.results.filter(r=>r.works).length;
    started=false;currentlyPlaying=false;pendingStart=false;activeClip=null;
    try{player.stopVideo();}catch(e){}
    refreshOrder();setCover(true);setButtons();updateProgress();
    status('🏈 Test abgeschlossen: '+good+'/'+footballProbe.results.length+' Quellen spielbar. Bitte „⬇ Testbericht“ herunterladen und hier senden. '+(good?'Beim Abspielen werden erfolgreiche Quellen bevorzugt.':'Wenn alle gesperrt bleiben, nutzt der Loop 6 Minuten Montana statt Football.'),good===0);
    render();
  }
  function startFootballProbe(){
    if(!isOriginal || footballProbe.active || sourceProbe.active)return;
    if(started && !confirm('Laufende Wiedergabe für den Football-Test unterbrechen?'))return;
    try{player?.stopVideo();}catch(e){}
    started=false;currentlyPlaying=false;pendingStart=false;
    footballProbe.active=true;footballProbe.index=0;footballProbe.results=[];
    status('🏈 Starte Einbettungstest für fünf Football-Quellen …');
    if(!playerReady){prepareApi();}else{playFootballProbe();}
  }
  function renderSourceProbe(message){
    byId('source-status').textContent=message;
    byId('source-results').textContent=sourceProbe.results.map(r=>(r.works?'✓ ':'? ')+r.title+' · '+r.id+' · '+r.detail).join('\n');
    byId('source-check').disabled=sourceProbe.active;byId('source-stop').disabled=!sourceProbe.active;
  }
  function startSourceProbe(){
    if(sourceProbe.active||footballProbe.active)return;
    const seen=new Set(), queue=makeClassic().map(i=>clips[i]).filter(c=>{if(seen.has(c.id))return false;seen.add(c.id);return true;});
    if(!queue.length){renderSourceProbe('Keine aktiven Quellen zum Prüfen.');return;}
    if(started&&!confirm('Wiedergabe für den Quellentest unterbrechen?'))return;
    started=false;currentlyPlaying=false;pendingStart=false;failurePending=false;clipSwitchToken++;
    try{player?.stopVideo();}catch(e){}setButtons();
    Object.assign(sourceProbe,{active:true,queue,index:0,results:[],first:null,awaiting:false,began:Date.now()});
    renderSourceProbe('Verbinde mit YouTube …');
    if(playerReady)playSourceProbe();else prepareApi();
  }
  function playSourceProbe(){
    if(!sourceProbe.active)return;
    const c=sourceProbe.queue[sourceProbe.index];if(!c){endSourceProbe(false);return;}
    sourceProbe.first=null;sourceProbe.began=Date.now();sourceProbe.awaiting=true;
    activeClip=c;setCover(false);byId('now-title').textContent='Quellentest: '+c.title;byId('now-category').textContent='TEST';
    renderSourceProbe(`Prüfe ${sourceProbe.index+1}/${sourceProbe.queue.length}: ${c.title}`);
    try{player.mute();player.loadVideoById({videoId:c.id,startSeconds:c.start,endSeconds:Math.max(c.end,c.start+8)});}catch(e){finishSourceProbe(false,'Ladefehler');}
  }
  function finishSourceProbe(works,detail){
    if(!sourceProbe.active||!sourceProbe.awaiting)return;
    sourceProbe.awaiting=false;
    const c=sourceProbe.queue[sourceProbe.index];sourceProbe.results.push({id:c.id,title:c.title,start:c.start,works,detail});
    if(works){playableVideoIds.add(c.id);blockedVideoIds.delete(c.id);}else if(/Fehler (100|101|150)\b/.test(detail))blockedVideoIds.add(c.id);
    addEvent('source-probe',c.id+' – '+detail);sourceProbe.index++;
    renderSourceProbe(`${sourceProbe.index}/${sourceProbe.queue.length} geprüft`);
    if(sourceProbe.index>=sourceProbe.queue.length){endSourceProbe(false);return;}
    const token=sourceProbe.token;setTimeout(()=>{if(sourceProbe.active&&token===sourceProbe.token)playSourceProbe();},700);
  }
  function endSourceProbe(cancelled){
    if(!sourceProbe.active)return;
    sourceProbe.active=false;sourceProbe.awaiting=false;sourceProbe.token++;activeClip=null;
    try{player?.stopVideo();}catch(e){}refreshOrder();setCover(true);setButtons();updateProgress();
    const good=sourceProbe.results.filter(x=>x.works).length;
    renderSourceProbe(`${cancelled?'Abgebrochen':'Abgeschlossen'}: ${good}/${sourceProbe.results.length} geprüften Quellen mit bestätigtem Zeitfortschritt.`);
    status('Quellentest '+(cancelled?'abgebrochen.':'beendet. Ergebnis im Menü Quellen & Tests.'));
  }
  function tickSourceProbe(){
    if(!sourceProbe.active)return;
    if(!sourceProbe.awaiting){if(Date.now()-sourceProbe.began>25000)endSourceProbe(true);return;}
    try{const c=sourceProbe.queue[sourceProbe.index],t=Number(player.getCurrentTime()),id=player.getVideoData?.().video_id;
      if((!id||id===c.id)&&Number.isFinite(t)&&t>=c.start-.5&&player.getPlayerState()===YT.PlayerState.PLAYING){
        if(sourceProbe.first===null)sourceProbe.first=t;
        if(t-sourceProbe.first>=3){finishSourceProbe(true,'Mindestens 3 Sekunden Zeitfortschritt');return;}
      }
    }catch(e){}
    if(Date.now()-sourceProbe.began>=25000)finishSourceProbe(false,'Zeitüberschreitung – nicht bestätigt');
  }
  function resetWatch(){watchTime=Date.now();watchProgress=null;}
  function stopForManualStart(){if(sourceProbe.active||footballProbe.active){status('Bitte zuerst den Quellentest beenden.');return false;}return true;}
  function start() {
    if(!stopForManualStart())return;
    if(!clips.length){status('Füge zuerst einen Clip hinzu.',true);return;}
    if(!order.length) refreshOrder();
    if(!order.length){status('Keine Clips in den aktiven Kategorien.',true);return;}
    manualPause=false;resetWatch();if(!started)failedRun=0;
    if(started && !failurePending && player && typeof player.playVideo==='function' && !currentlyPlaying){
      try {player.mute();player.playVideo();currentlyPlaying=true;setButtons();setCover(false);return;} catch(e) {}
    }
    if(started && currentlyPlaying){ pause();return; }
    if(failurePending){failurePending=false;clipSwitchToken++;switching=false;advance();return;}
    pendingStart=true;prepareApi();
    if(playerReady && player && typeof player.loadVideoById==='function')playCurrent();
    else status('Verbinde mit YouTube …');
  }
  function pause() {manualPause=true;switching=false;if(player && player.pauseVideo) player.pauseVideo();currentlyPlaying=false;setButtons();status('Pausiert. Drücke WEITER, um fortzufahren.');}
  function advance() {
    if(!clips.length)return;
    if(!order.length)refreshOrder();
    if(!order.length)return;failurePending=false;
    if(switching) { // Der END-Status eines alten Videos darf den neuen Clip nicht überspringen.
      return;
    }
    pos++;
    if(pos>=order.length){
      if(!loop){currentlyPlaying=false;started=false;pos=0;try{player?.stopVideo();}catch(e){}setCover(true);setButtons();status('Playlist beendet. LOOP kann oben eingeschaltet werden.');return;}
      refreshOrder();
    }
    playCurrent();
  }
  function nextClip(){if(!stopForManualStart()||!clips.length)return;failedRun=0;switching=false;clipSwitchToken++;if(!started){start();return;}advance();}
  // Cover/contain switch for ultrawide phone displays and iPad/AirPlay/HDMI.
  // Does NOT bypass YouTube embeds or remove black bars baked into source
  // videos, or bars introduced by hardware-level AirPlay mirroring.
  let fillCinema = true;
  let cinemaResizeRAF = 0;
  function updateCinemaCrop() {
    const shell=byId('video-shell');
    const button=byId('theater-fill');
    button.textContent=fillCinema?'🔎 Füllen: AN':'▣ Originalformat';
    button.setAttribute('aria-pressed',String(fillCinema));
    button.title=fillCinema?'Bildfüllend: obere/untere oder seitliche Bildteile werden ggf. abgeschnitten. Tippen für Originalformat.':'Originalformat mit vollständigem Bild. Tippen zum bildfüllenden Zoomen.';
    shell.classList.toggle('fill-cinema',isCinema && fillCinema);
    if(!isCinema || !fillCinema) {
      shell.style.removeProperty('--cinema-iframe-width');
      shell.style.removeProperty('--cinema-iframe-height');
      return;
    }
    // Use actual stage geometry, not screen orientation assumptions. Compute
    // a 16:9 rectangle large enough to completely cover the viewport.
    const box=shell.getBoundingClientRect();
    const w=box.width || window.innerWidth;
    const h=box.height || window.innerHeight;
    const mediaW=Math.max(w,h*(16/9));
    const mediaH=mediaW*(9/16);
    shell.style.setProperty('--cinema-iframe-width',Math.ceil(mediaW+2)+'px');
    shell.style.setProperty('--cinema-iframe-height',Math.ceil(mediaH+2)+'px');
  }
  function scheduleCinemaCrop(){
    cancelAnimationFrame(cinemaResizeRAF);
    cinemaResizeRAF=requestAnimationFrame(updateCinemaCrop);
  }
  window.addEventListener('resize',scheduleCinemaCrop);
  window.addEventListener('orientationchange',()=>setTimeout(scheduleCinemaCrop,250));
  if(window.visualViewport) window.visualViewport.addEventListener('resize',scheduleCinemaCrop);
  // iPadOS 16.4+ supports true fullscreen for arbitrary page elements. Keep a
  // cinema-mode CSS fallback for browsers/AirPlay mirroring that reject it.
  async function showCinema(on){
    const shell=byId('video-shell');
    if(on){
      isCinema=true;
      shell.classList.add('theater');
      byId('theater-actions').classList.remove('hidden');byId('tv-reveal').classList.remove('hidden');wakeTV();
      document.body.style.overflow='hidden';
      updateCinemaCrop();
      try {
        if(typeof shell.requestFullscreen==='function'){
          await shell.requestFullscreen();
          scheduleCinemaCrop();
          status('Beamer-Modus aktiv. 🔎 Füllen: AN entfernt äußere 16:9-Ränder durch leichtes Beschneiden.');
        } else if(typeof shell.webkitRequestFullscreen==='function'){
          await shell.webkitRequestFullscreen();
          scheduleCinemaCrop();
          status('Beamer-Modus aktiviert. 🔎 Füllen: AN kann Bildränder beschneiden.');
        } else {
          status('Beamer-Modus aktiv. 🔎 Füllen: AN vergrößert das YouTube-Bild. AirPlay-Spiegelung kann zusätzlich eigene Ränder erzeugen.');
        }
      } catch(e){
        status('Beamer-Modus aktiv (CSS-Vollbild). Mit 🔎 Füllen / Originalformat kannst du die Bildränder einstellen.');
      }
    } else {
      isCinema=false;
      shell.classList.remove('theater');
      byId('theater-actions').classList.add('hidden');byId('tv-reveal').classList.add('hidden');clearTimeout(tvTimer);
      document.body.style.overflow='';
      updateCinemaCrop();
      if(document.fullscreenElement || document.webkitFullscreenElement){
        try {
          if(document.exitFullscreen) await document.exitFullscreen();
          else if(document.webkitExitFullscreen) await document.webkitExitFullscreen();
        } catch(e){}
      }
    }
  }
  // Preserve the CSS beamer mode if WebKit or YouTube exits native fullscreen
  // during an automatic clip transition. Use "✕ Schließen" to leave the mode.
  function onNativeFullscreenChange(){
    if(isCinema) scheduleCinemaCrop();
  }
  document.addEventListener('fullscreenchange',onNativeFullscreenChange);
  document.addEventListener('webkitfullscreenchange',onNativeFullscreenChange);
  function edit(i){ const c=clips[i]; if(!c||!stopForManualStart())return;togglePanel('editor',true);editIndex=i;byId('clip-url').value='https://www.youtube.com/watch?v='+c.id;byId('clip-title').value=c.title;byId('clip-start').value=fmt(c.start);byId('clip-end').value=fmt(c.end);byId('clip-category').value=c.category;byId('edit-heading').textContent='✎ Clip bearbeiten';byId('save-clip').textContent='ÄNDERUNGEN SPEICHERN';byId('cancel-edit').classList.remove('hidden');byId('clip-form').scrollIntoView({behavior:'smooth',block:'center'}); }
  function clearForm(){editIndex=-1;byId('clip-form').reset();byId('clip-start').value='00:00';byId('clip-end').value='05:00';byId('edit-heading').textContent='+ YouTube-Ausschnitt hinzufügen';byId('save-clip').textContent='+ CLIP SPEICHERN';byId('cancel-edit').classList.add('hidden');}
  function restartAfterChange(){save();refreshOrder();pendingStart=false;failedRun=0;failurePending=false;manualPause=false;switching=false;if(started){started=false;currentlyPlaying=false;activeClip=null;currentPlayItem=-1;clipSwitchToken++;if(player && player.stopVideo) try{player.stopVideo();}catch(e){}setCover(true);setButtons();status('Bibliothek gespeichert. Drücke START, um die aktualisierte Playlist zu starten.');}render();drawPlaylist();}
  byId('clip-form').addEventListener('submit',e=>{e.preventDefault();if(!stopForManualStart())return;let id=parseId(byId('clip-url').value),start=toSeconds(byId('clip-start').value),end=toSeconds(byId('clip-end').value);if(!id){alert('Bitte einen gültigen YouTube-Link eingeben.');return;}if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>43200){alert('Start und Ende bitte als mm:ss angeben. Das Ende muss nach dem Start liegen.');return;}let c={id,title:byId('clip-title').value.trim().slice(0,100),category:byId('clip-category').value,start,end};if(!c.title){alert('Bitte einen Titel eingeben.');return;}if(editIndex>=0)clips[editIndex]=c;else clips.push(c);clearForm();restartAfterChange();status('Clip erfolgreich gespeichert.');});
  byId('cancel-edit').addEventListener('click',clearForm);
  byId('clip-list').addEventListener('click',e=>{
    const btn=e.target.closest('[data-act]');if(!btn)return;
    const i=Number(btn.dataset.i),act=btn.dataset.act;if(!clips[i]||!stopForManualStart())return;
    if(act==='edit')edit(i);
    else if(act==='delete'){if(confirm('Diesen Clip aus der Bibliothek entfernen?')){clips.splice(i,1);if(editIndex===i)clearForm();restartAfterChange();}}
    else if(act==='up'||act==='down'){const j=i+(act==='up'?-1:1);if(j<0||j>=clips.length)return;[clips[i],clips[j]]=[clips[j],clips[i]];restartAfterChange();}
    else if(act==='watch'){if(!enabled.has(clips[i].category)){enabled.add(clips[i].category);save();}refreshOrder();pos=order.indexOf(i);failedRun=0;currentlyPlaying=false;started=false;pendingStart=true;prepareApi();if(playerReady&&player&&player.loadVideoById)playCurrent();else status('YouTube-Player wird geladen …');}
  });
  byId('btn-play').addEventListener('click',start);
  byId('cover-start').addEventListener('click',()=>{if(!stopForManualStart())return;manualPause=false;resetWatch();if(started && !failurePending && player && typeof player.playVideo==='function' && !currentlyPlaying){setCover(false);try{player.playVideo();currentlyPlaying=true;setButtons();}catch(e){start();}}else start();});
  byId('btn-next').addEventListener('click',nextClip);byId('theater-next').addEventListener('click',nextClip);
  byId('btn-loop').addEventListener('click',()=>{loop=!loop;save();render();});
  byId('btn-mode').addEventListener('click',()=>{if(!stopForManualStart())return;const wasStarted=started;const oldIndex=currentPlayItem;mode=mode==='classic'?'mix':'classic';save();refreshOrder();if(wasStarted&&order.includes(oldIndex))pos=order.indexOf(oldIndex);render();status(mode==='mix'?'Smart Mix aktiviert. Beim nächsten Start werden Clips nach Kategorien gewichtet gemischt.':'Klassische Reihenfolge aktiviert.');});
  byId('btn-cinema').addEventListener('click',()=>showCinema(!isCinema));byId('theater-close').addEventListener('click',()=>showCinema(false));
  byId('theater-fill').addEventListener('click',()=>{fillCinema=!fillCinema;updateCinemaCrop();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isCinema)showCinema(false);});
  byId('export-btn').addEventListener('click',()=>{const content=JSON.stringify({app:'Wilderness Loop',version:isOriginal?2:3,edition:edition.id,exportedAt:new Date().toISOString(),clips},null,2);const blob=new Blob([content],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=isOriginal?'wilderness-loop-backup.json':'wilderness-loop-christmas-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Backup als JSON-Datei erstellt. Im Dateien-Ordner speichern.');});
  byId('import-btn').addEventListener('click',()=>byId('import-file').click());
  byId('import-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file||!stopForManualStart())return;try{if(file.size>1048576)throw Error('Datei zu groß (max. 1 MB).');const data=JSON.parse(await file.text());const list=saneClips(Array.isArray(data)?data:data.clips);if(!list)throw Error('Ungültige Backup-Datei.');if(confirm('Die aktuelle Bibliothek mit '+list.length+' importierten Clips ersetzen?')){clips=list;clearForm();restartAfterChange();status('Backup erfolgreich importiert.');}}catch(err){status('Import fehlgeschlagen: '+err.message,true);}e.target.value='';});
  function rateClip(rating) {
    if(!started || currentPlayItem<0 || !clips[currentPlayItem]) {status('Bitte erst einen Clip starten, den du bewerten möchtest.');return;}
    const c=clips[currentPlayItem];reviews[reviewKey(c)]=rating;
    try{localStorage.setItem(REVIEW_KEY,JSON.stringify(reviews));}catch(e){}
    addEvent('rating',rating+' – '+c.title);
    render();drawPlaylist();status(rating==='good'?'👍 Clip als passend markiert.':'👎 Clip zur Überarbeitung markiert. Im Testbericht enthalten.');
  }
  byId('btn-good').addEventListener('click',()=>rateClip('good'));
  byId('btn-bad').addEventListener('click',()=>rateClip('bad'));
  byId('football-test-btn').addEventListener('click',startFootballProbe);
  byId('report-btn').addEventListener('click',()=>{
    const report={app:'Wilderness Loop',version:isOriginal?'2.2':'3.0-dev',edition:edition.id,createdAt:new Date().toISOString(),footballProbeResults:footballProbe.results,sourceProbeResults:sourceProbe.results,blockedSources:[...blockedVideoIds],playableSources:[...playableVideoIds],remarks:'Automatisch erkannte Video-Probleme und manuelle Bewertungen vom iPad; keine automatische Sichtprüfung aller Szenen.',events,reviews,clips};
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=isOriginal?'wilderness-loop-testbericht.json':'wilderness-loop-christmas-testbericht.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
    status('Testbericht exportiert. Die JSON-Datei kannst du mir hier hochladen, damit ich die problematischen Clips gezielt verbessere.');
  });
  byId('reset-btn').addEventListener('click',()=>{if(!stopForManualStart())return;if(confirm(isOriginal?'Die gesamte Clipbibliothek durch WILDERNESS LOOP 2.2 (75 Clips, College-Football-Quellen) ersetzen? Eigene Änderungen gehen verloren. Am besten vorher Backup erstellen.':'Winterbibliothek auf den hinterlegten Standard zurücksetzen? Eigene Änderungen gehen verloren. Am besten vorher Backup erstellen.')){clips=defaultClips.map(x=>({...x}));clearForm();restartAfterChange();status(isOriginal?'Wilderness Loop 2.2 geladen: 15 Football-Positionen mit fünf neuen Quellen.':'Winter-Standard geladen.');}});
  timer=setInterval(()=>{
    if(sourceProbe.active){tickSourceProbe();return;}
    if(footballProbe.active){
      try{
        if(player){
          const t=Number(player.getCurrentTime());
          if(Number.isFinite(t) && t>=23 && player.getPlayerState()===YT.PlayerState.PLAYING){
            finishFootballProbe(true,'Wiedergabe von mindestens 3 Sekunden bestätigt');
          }
        }
      }catch(e){}
      return;
    }
    if(!player || !started || manualPause || failurePending || !current())return;
    try {
      const c=activeClip || current(), t=Number(player.getCurrentTime());
      if(Number.isFinite(t)&&player.getPlayerState()===YT.PlayerState.PLAYING){
        if(watchProgress===null||t>watchProgress+.15){if(watchProgress!==null)failedRun=0;watchProgress=t;watchTime=Date.now();}
      }
      if(watchdogOn&&Date.now()-watchTime>=25000){handleBadClip('Watchdog: 25 Sekunden ohne Wiedergabefortschritt');return;}
      if(!Number.isFinite(t)||!currentlyPlaying)return;
      if(!videoDurationChecked && !switching && t>=c.start+2){
        const dur=Number(player.getDuration());
        if(Number.isFinite(dur)&&dur>0){
          videoDurationChecked=true;
          if(c.start>=dur-1 || c.end>dur+2){
            handleBadClip('Quelle ist nur '+fmt(dur)+' lang, geplant bis '+fmt(c.end));return;
          }
        }
      }
      updateProgress(Math.max(0,t-c.start),c.end-c.start);
      if(t>=c.end-.12 && !switching)nextClip();
    }catch(e){}
  },350);

  function drawPlaylist(){
    const playlistTotal=clips.reduce((sum,c)=>sum+c.end-c.start,0);
    const totals=Object.keys(categories).map(k=>({k,seconds:clips.filter(x=>x.category===k).reduce((sum,c)=>sum+c.end-c.start,0)}));
    byId('playlist-stats').innerHTML=`<span class="playlist-stat"><b>${clips.length}</b> Ausschnitte</span><span class="playlist-stat"><b>${fmt(playlistTotal)}</b> Spielzeit</span>`+totals.map(x=>`<span class="playlist-stat">${categories[x.k]} <b>${Math.round(x.seconds/Math.max(playlistTotal,1)*100)}%</b></span>`).join('');
    const chunks=[];
    for(let i=0;i<clips.length;i+=15){chunks.push(clips.slice(i,i+15).map((c,j)=>({...c,_idx:i+j})));}
    let accum=0;
    byId('playlist-blocks').innerHTML=chunks.map((chunk,block)=>{
      const subtotal=chunk.reduce((a,c)=>a+c.end-c.start,0);
      const start=accum;accum+=subtotal;
      return `<details class="playlist-block" ${block===0?'open':''}><summary><span>${isOriginal?'🌲':'❄️'} KAPITEL ${block+1} &nbsp; · &nbsp; ${fmt(start)}–${fmt(accum)}</span><span>🕘 ${fmt(subtotal)} &nbsp; ▾</span></summary><div class="playlist-scroll"><table class="playlist-table"><thead><tr><th>Nr.</th><th>Genre</th><th>Video / Thema</th><th>Quelle</th><th>Von</th><th>Bis</th><th>Dauer</th><th>▶</th><th>Bearb.</th></tr></thead><tbody>`+chunk.map(c=>`<tr><td>${c._idx+1}</td><td>${esc(categories[c.category])}</td><td class="clip-name">${esc(c.title)}${isTrial(c)?' <span title="Neue, noch nicht vollständig geprüfte Quelle">🧪</span>':''}${reviews[reviewKey(c)]==='bad'?' 👎':reviews[reviewKey(c)]==='good'?' 👍':''}</td><td><a class="yt-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(c.id)}&t=${c.start}s" target="_blank" rel="noopener noreferrer">YouTube ↗</a></td><td>${fmt(c.start)}</td><td>${fmt(c.end)}</td><td>${fmt(c.end-c.start)}</td><td><button type="button" class="pick-btn" data-play-idx="${c._idx}" title="Diesen Clip starten">▶</button></td><td><button type="button" class="pick-btn" data-edit-idx="${c._idx}" title="Zeitfenster ändern">✎</button></td></tr>`).join('')+`</tbody></table></div></details>`;
    }).join('');
  }
  byId('playlist-blocks').addEventListener('click', e=>{
    const editButton=e.target.closest('[data-edit-idx]');if(editButton){ edit(Number(editButton.dataset.editIdx));return; }
    const b=e.target.closest('[data-play-idx]');if(!b)return;
    if(!stopForManualStart())return;const i=Number(b.dataset.playIdx);if(!clips[i])return;enabled.add(clips[i].category);mode='classic';refreshOrder();pos=order.indexOf(i);failedRun=0;started=false;currentlyPlaying=false;pendingStart=true;
    save();prepareApi();if(playerReady&&player&&player.loadVideoById)playCurrent();
    document.getElementById('player').scrollIntoView({behavior:'smooth'});
  });
  byId('btn-playlist-start').addEventListener('click',()=>{
    if(!stopForManualStart())return;
    if(!clips.length){status('Füge zuerst einen Clip hinzu.',true);return;}
    mode='classic';refreshOrder();if(!order.length){status('Keine Clips in den aktiven Kategorien.',true);return;}failedRun=0;pos=0;started=false;currentlyPlaying=false;pendingStart=true;save();
    prepareApi();if(playerReady&&player&&player.loadVideoById)playCurrent();
    document.getElementById('player').scrollIntoView({behavior:'smooth'});
  });

  const panels={playlist:['playlist','library-panel'],editor:['editor'],settings:['settings-panel'],info:['info-panel','youtube-notice']};
  function togglePanel(name,force){const ids=panels[name];const show=force??byId(ids[0]).classList.contains('hidden');
    for(const [key,items] of Object.entries(panels)){const on=key===name&&show;items.forEach(id=>byId(id).classList.toggle('hidden',!on));byId('open-'+key).setAttribute?.('aria-expanded',String(on));}
    if(show&&name!=='playlist')byId(ids[0]).scrollIntoView?.({behavior:'smooth',block:'nearest'});
  }
  for(const name of Object.keys(panels)){byId('open-'+name).addEventListener('click',()=>togglePanel(name));byId('close-'+name).addEventListener('click',()=>togglePanel(name,false));}
  byId('category-controls').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b||!stopForManualStart())return;const k=b.dataset.category;if(!Object.hasOwn(categories,k))return;if(enabled.has(k)){if(enabled.size===1){status('Mindestens eine Kategorie muss aktiv bleiben.');return;}enabled.delete(k);}else enabled.add(k);applyFilters();});
  byId('categories-all').addEventListener('click',()=>{if(!stopForManualStart())return;enabled=new Set(Object.keys(categories));applyFilters();});
  byId('btn-watchdog').addEventListener('click',()=>{watchdogOn=!watchdogOn;resetWatch();save();renderFilters();});
  byId('source-check').addEventListener('click',startSourceProbe);byId('source-stop').addEventListener('click',()=>endSourceProbe(true));
  function wakeTV(){if(!isCinema)return;const controls=byId('theater-actions');controls.classList.remove('tv-idle');clearTimeout(tvTimer);tvTimer=setTimeout(()=>{if(isCinema)controls.classList.add('tv-idle');},4500);}
  byId('tv-reveal').addEventListener('click',wakeTV);byId('theater-actions').addEventListener('pointermove',wakeTV);byId('theater-actions').addEventListener('focusin',wakeTV);
  refreshOrder();render();setButtons();updateProgress();drawPlaylist();
  if(autoUpgrade)status('✅ Standard-Playlist wurde auf V2.2 aktualisiert. Für neue Football-Quellen: erst 🏈 Quellen testen.');
  else if(isOriginal && hasOwnCollection)status('Deine eigene Bibliothek bleibt erhalten. Für neue Football-Quellen: erst Backup, dann „↺ V2.2 laden“.');
  else if(!isOriginal && !clips.length)status('Winterbibliothek vorbereitet. Noch keine recherchierten Videos vorhanden.');
})();
