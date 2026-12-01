/* Add future editions here; a full navigation reload keeps the YouTube player state isolated. */
(() => {
  'use strict';
  const registry = {
    original: {id:'original', title:'The American Experience', data:window.WL_ORIGINAL, storage:window.WL_STORAGE.original},
    christmas: {id:'christmas', title:'Northern Christmas Edition', data:window.WL_CHRISTMAS, storage:window.WL_STORAGE.christmas}
  };
  const requested = new URLSearchParams(location.search).get('edition');
  const edition = Object.hasOwn(registry,requested) ? registry[requested] : registry.original;
  window.WL_EDITION = edition;
  if(edition.id !== 'christmas') return;
  document.documentElement.dataset.edition='christmas';
  document.title='Wilderness Loop — Northern Christmas Edition';
  document.querySelector('meta[name="theme-color"]').content='#14251e';
  document.querySelector('meta[name="description"]').content='Wilderness Loop — Northern Christmas Edition: Winter, Wildnis und Polarlichter.';
  document.querySelector('.top .eyebrow').textContent='Independent home cinema · Northern Christmas';
  document.querySelector('.top h1').innerHTML='❄️ Wilderness <span style="color:var(--amber)">Loop</span>';
  document.querySelector('.top .subtitle').textContent='Lappland · Polarlichter · Wildnis · Weihnachten';
  document.querySelector('.top .badge').textContent='NORTHERN CHRISTMAS · V3.0 · PREVIEW';
  document.querySelector('.playlist-hero .eyebrow').textContent='DEINE WINTERSAMMLUNG · RECHERCHESTAND';
  document.querySelector('.playlist-title').textContent='🎄 NORTHERN CHRISTMAS';
  document.querySelector('.playlist-hero p').textContent='106 Ausschnitte · 10:23:59 geplante Laufzeit · 11 Kategorien';
  document.querySelector('.playlist-hero .warning').textContent='Phase 5: Erweiterte Vorauswahl. Einbettung und einzelne Zeitfenster sind noch nicht praktisch geprüft. Nutze den Quellencheck unter Info. Eigene gespeicherte Clips bleiben erhalten; „Winter-Standard laden“ übernimmt diese Sammlung.';
  document.querySelector('#btn-playlist-start').textContent='▶ WINTER-PLAYLIST STARTEN';
  document.querySelector('#cover .symbol').textContent='❄️';
  document.querySelector('#cover h2').textContent=edition.title;
  document.querySelector('#cover p').textContent='Winter, Wildnis und Weihnachten. Starte die kuratierte Vorauswahl stumm.';
  document.querySelector('#now-title').textContent='Deine Northern Christmas Edition wartet';
  document.querySelector('#clip-title').placeholder='z. B. Polarlichter über Lappland';
  const select=document.querySelector('#clip-category');
  select.replaceChildren(...Object.entries(edition.data.categories).map(([value,label])=>new Option(label,value)));
  document.querySelector('#reset-btn').textContent='↺ Winter-Standard laden';
  document.querySelector('#football-test-btn').classList.add('hidden');
  document.querySelector('aside .box-pad.lightweight').textContent='Smart Mix: Elf Winterkategorien mit eigener Gewichtung. Playlist, Bewertungen und Einstellungen werden unabhängig von der American Experience in diesem Browser gespeichert.';
})();
