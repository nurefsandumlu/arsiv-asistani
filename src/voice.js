/* ================= Sesle giriş =================
   Varsayılan: sadece cihaz içi (Chrome processLocally). Ses Google'a gönderilmez.
   Kullanıcı kararı (09.12.2026): bulut tanıma seçeneği YOK. */
const VOICE = { SR: window.SpeechRecognition || window.webkitSpeechRecognition, active: null };
const TR_NUM = { 'sıfır': 0, 'sifir': 0, 'bir': 1, 'iki': 2, 'üç': 3, 'uc': 3, 'dört': 4, 'dort': 4, 'beş': 5, 'bes': 5, 'altı': 6, 'alti': 6, 'yedi': 7, 'sekiz': 8, 'dokuz': 9, 'on': 10, 'yirmi': 20, 'otuz': 30, 'kırk': 40, 'kirk': 40, 'elli': 50, 'altmış': 60, 'altmis': 60, 'yetmiş': 70, 'yetmis': 70, 'seksen': 80, 'doksan': 90 };
const TR_MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const TR_MONTHS_N = TR_MONTHS.map(norm);
/* "iki bin yirmi altı" -> 2026, "dört bir sıfır sıfır" -> 4100 (tek tek söylenen rakamlar) */
function wordsToDigits(text) {
  const toks = String(text).toLocaleLowerCase('tr-TR').split(/\s+/);
  const out = []; let seq = [];
  const flush = () => {
    if (!seq.length) return;
    if (seq.length >= 3 && seq.every(t => TR_NUM[t] !== undefined && TR_NUM[t] < 10)) out.push(seq.map(t => TR_NUM[t]).join(''));
    else { let total = 0, cur = 0; for (const t of seq) { if (t === 'yüz' || t === 'yuz') cur = (cur || 1) * 100; else if (t === 'bin') { total += (cur || 1) * 1000; cur = 0; } else cur += TR_NUM[t]; } out.push(String(total + cur)); }
    seq = [];
  };
  for (const t of toks) { const c = t.replace(/[.,]$/, ''); if (TR_NUM[c] !== undefined || c === 'yüz' || c === 'yuz' || c === 'bin') seq.push(c); else { flush(); out.push(t); } }
  flush();
  return out.join(' ');
}
/* Konuşulan tarihi bulur: "1 aralık 2026", "bir aralık", "bugün", "dün", "01.12.2026" */
function spokenDate(text) {
  const t = wordsToDigits(text); const n = norm(t);
  if (/\bBUGUN\b/.test(n)) return isoToday();
  if (/\bDUN\b/.test(n)) return addDays(isoToday(), -1);
  if (/\bYARIN\b/.test(n)) return addDays(isoToday(), 1);
  const d = findDates(t); if (d.length) return d[0];
  const m = n.match(new RegExp(`\\b(\\d{1,2}) (${TR_MONTHS_N.join('|')})(?: (\\d{4}))?`));
  if (m) { const y = m[3] || String(new Date().getFullYear()); return validISO(y, TR_MONTHS_N.indexOf(m[2]) + 1, m[1]); }
  const m2 = n.match(/\b(\d{1,2}) (\d{1,2}) (\d{4})\b/); if (m2) return validISO(m2[3], m2[2], m2[1]);
  return null;
}
/* Bir cümleden isim, tarih, protokol, yer bilgilerini ayıklar */
function parseSpoken(text) {
  let t = wordsToDigits(text);
  const res = { raw: text };
  const take = (re, key, fn = x => x) => { const m = t.match(re); if (m) { res[key] = fn(m[1]); t = t.replace(m[0], ' '); } };
  take(/\bkutu\s*(\w+)/i, 'kutu'); take(/\braf\s*(\w+)/i, 'raf'); take(/\bklasör\s*([\w\-.]+)/i, 'klasor');
  take(/\bprotokol(?:\s*no(?:su)?)?\s*(\d[\d\s]{3,})/i, 'protocol', x => digits(x));
  take(/\bnot\s*[:,]?\s*(.+)$/i, 'note');
  const dt = spokenDate(t);
  if (dt) {
    res.date = dt;
    const mn = TR_MONTHS.join('|');
    t = t.replace(new RegExp(`\\b\\d{1,2}\\s*(${mn})(\\s*\\d{4})?`, 'i'), ' ').replace(/\b\d{1,2}[.\/\-]\d{1,2}[.\/\-]\d{2,4}\b/, ' ').replace(/\b(bugün|dün|yarın)\b/i, ' ').replace(/\btarih(i)?\b/i, ' ');
  }
  if (!res.protocol) { const p = t.match(/\b\d{5,12}\b/); if (p) { res.protocol = p[0]; t = t.replace(p[0], ' '); } }
  const name = t.replace(/\b(isim|adı|ad|soyadı|hasta|tarih)\b/gi, ' ').replace(/[^A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (name) res.name = trUpper(name);
  return res;
}
async function voiceStatus() {
  if (!VOICE.SR) return 'yok';
  if (!VOICE.SR.available) return 'yok';
  try { return await VOICE.SR.available({ langs: ['tr-TR'], processLocally: true }); } catch (e) { return 'yok'; }
}
/* Bir kez dinler, söyleneni döndürür */
async function listenOnce(onState) {
  const st = await voiceStatus();
  if (st === 'yok' || st === 'unavailable') { toast('Bu bilgisayarın tarayıcısında cihaz içi Türkçe ses tanıma yok. Chrome\'u güncelleyin ya da Ayarlar\'a bakın.', 7000); throw new Error('ses yok'); }
  if (st === 'downloadable' || st === 'downloading') {
    toast('Türkçe ses paketi bir kez indiriliyor (hasta bilgisi değil, sadece dil paketi)…', 8000);
    const ok = await VOICE.SR.install({ langs: ['tr-TR'], processLocally: true }).catch(() => false);
    if (!ok) { toast('Türkçe ses paketi kurulamadı.'); throw new Error('kurulamadı'); }
  }
  return new Promise((resolve, reject) => {
    const r = new VOICE.SR(); r.lang = 'tr-TR'; r.interimResults = false; r.maxAlternatives = 1; r.continuous = false;
    r.processLocally = true; /* kullanıcı kararı: ses asla buluta gitmez */
    let got = '';
    r.onresult = e => { got = [...e.results].map(x => x[0].transcript).join(' '); };
    r.onerror = e => { onState && onState(false); VOICE.active = null; if (e.error === 'no-speech') resolve(''); else { toast('Ses tanıma hatası: ' + e.error); reject(new Error(e.error)); } };
    r.onend = () => { onState && onState(false); VOICE.active = null; resolve(got.trim()); };
    VOICE.active = r; onState && onState(true); r.start();
  });
}
function stopListening() { try { VOICE.active?.stop(); } catch (e) { } }
/* Sayfadaki yazı kutularının yanına 🎤 düğmesi ekler */
function addMics(root) {
  if (!VOICE.SR) return;
  $$('input:not([type]), input[type=text], input[type=search]', root).forEach(inp => {
    if (inp.dataset.mic || inp.dataset.nomic !== undefined || inp.closest('.ac-list')) return;
    inp.dataset.mic = '1';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mic'; b.title = 'Sesle yaz'; b.textContent = '🎤';
    const wrap = document.createElement('span'); wrap.className = 'micwrap';
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp); wrap.appendChild(b);
    b.onclick = async () => {
      if (VOICE.active) { stopListening(); return; }
      try {
        const txt = await listenOnce(on => b.classList.toggle('on', on)); if (!txt) return;
        const lab = (inp.closest('label')?.textContent || '') + ' ' + (inp.placeholder || '');
        inp.value = /tarih/i.test(lab) ? (fmtDate(spokenDate(txt)) || txt) : /protokol/i.test(lab) ? digits(wordsToDigits(txt)) : txt;
        inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (e) { }
    };
  });
}

/* ---------- Sesle hızlı kayıt ---------- */
VIEWS.voice = async (m, arg) => {
  const st = await voiceStatus();
  const list = (await DB.all('docs')).filter(d => d.type === 'sesli').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  m.innerHTML = `<h2>Sesle hızlı kayıt</h2>
  <p class="sub">Elinizdeki evrakı okuyun, kayıt düşsün, sıradakine geçin. Örnek: <i>"Ayşe Gül Çakırtaş, 1 Aralık 2026, protokol 4100231, kutu 3"</i>. Sonradan bu evrak taranırsa program aynı isim ve tarihli kaydı bulup PDF'i ona bağlar.</p>
  ${st === 'yok' || st === 'unavailable' ? `<div class="warnbox">Bu tarayıcıda cihaz içi Türkçe ses tanıma bulunamadı. Chrome'u en son sürüme güncelleyin. Bu arada aşağıdaki kutulara elle de yazabilirsiniz.</div>` : ''}
  <div class="card">
    <div class="row"><button class="btn p" id="vgo" style="font-size:20px;padding:14px 26px">🎤 Konuş</button>
    <label class="f" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" id="vcont"> Sürekli dinle (her kayıttan sonra kendiliğinden tekrar dinler)</label>
    <span id="vst" class="muted"></span></div>
    <div class="row" style="margin-top:12px">
      <label class="f" style="flex:1;min-width:220px">Ad Soyad<input id="vn" data-nomic></label>
      <label class="f">Tarih<input id="vd" style="width:140px" data-nomic></label>
      <label class="f">Protokol<input id="vp" style="width:140px" data-nomic></label>
      <label class="f">Kutu<input id="vk" style="width:80px" data-nomic></label>
      <label class="f" style="flex:1;min-width:160px">Not<input id="vno" data-nomic></label>
      <button class="btn g" id="vsave" style="margin-top:18px">✔ Kaydet (Enter)</button></div>
    <p class="muted" id="vraw" style="margin:8px 0 0"></p>
  </div>
  <div class="card"><h3>Sesli kayıtlar (${list.length})</h3>${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>Tarih</th><th>Ad Soyad</th><th>Protokol</th><th>Yer</th><th>Not</th><th>PDF</th><th></th></tr></thead><tbody>${list.slice(0, 300).map(d => `<tr><td>${fmtDate(d.date)}</td><td>${esc(d.name)}</td><td>${esc(d.protocol)}</td><td>${esc(locStr(d.loc))}</td><td>${esc(d.note)}</td><td>${d.hasFile ? '✔' : '<span class="muted">bekliyor</span>'}</td><td><button class="btn s" data-edit="${d.id}">Düzelt</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Henüz kayıt yok.</p>'}</div>`;
  bindDocTable(m);
  const fill = p => { if (p.name) $('#vn').value = p.name; if (p.date) $('#vd').value = fmtDate(p.date); if (p.protocol) $('#vp').value = p.protocol; if (p.kutu) $('#vk').value = p.kutu; if (p.note) $('#vno').value = p.note; $('#vraw').textContent = 'Duyulan: "' + p.raw + '"'; };
  const save = async () => {
    const name = trUpper($('#vn').value.trim()); const date = parseUserDate($('#vd').value) || spokenDate($('#vd').value);
    if (!name) { toast('İsim boş.'); return false; }
    if (!date) { toast('Tarih anlaşılamadı, 01.12.2026 gibi yazın.'); return false; }
    const doc = { id: uid(), type: 'sesli', name, protocol: digits($('#vp').value), barcode: '', date, pageCount: 0, hasOnam: false, hasFile: false, status: 'ok', warn: [], how: 'sesle girildi', ocrText: '', source: 'sesli kayıt', sourcePages: [], batch: 'sesli', order: 0, loc: { klasor: '', kutu: $('#vk').value.trim(), raf: '' }, note: $('#vno').value.trim(), createdAt: new Date().toISOString() };
    await DB.put('docs', doc); toast(`Kaydedildi: ${name}, ${fmtDate(date)}`);
    return true;
  };
  const go = async () => {
    try {
      $('#vst').textContent = 'Dinliyorum… konuşun';
      const txt = await listenOnce(on => { $('#vgo').classList.toggle('on', on); $('#vgo').textContent = on ? '⏹ Dinliyor…' : '🎤 Konuş'; });
      $('#vst').textContent = '';
      if (!txt) return;
      const nt = norm(txt);
      if (/^(KAYDET|TAMAM|EVET)$/.test(nt)) { if (await save()) nav('voice', { cont: $('#vcont').checked }); return; }
      fill(parseSpoken(txt));
      if ($('#vcont').checked) { await sleep(400); if (await save()) { nav('voice', { cont: true }); } }
    } catch (e) { $('#vst').textContent = ''; }
  };
  $('#vgo').onclick = () => VOICE.active ? stopListening() : go();
  $('#vsave').onclick = async () => { if (await save()) nav('voice'); };
  m.onkeydown = async e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if (await save()) nav('voice'); } };
  if (arg?.cont) { $('#vcont').checked = true; setTimeout(go, 300); }
};
/* Taranan evrak, sesli kayıtla aynı isim+tarihteyse PDF'i o kayda bağlar */
async function matchVoiceRecord(doc) {
  if (!doc.name || !doc.date) return;
  const n = norm(doc.name);
  const cands = (await DB.byIndex('docs', 'date', doc.date)).filter(d => d.type === 'sesli' && !d.hasFile && norm(d.name) === n);
  if (!cands.length) return;
  const v = cands[0];
  doc.loc = { ...v.loc, ...Object.fromEntries(Object.entries(doc.loc || {}).filter(([, x]) => x)) };
  doc.note = [doc.note, v.note].filter(Boolean).join(' · ');
  if (!doc.protocol && v.protocol) doc.protocol = v.protocol;
  doc.warn = [...(doc.warn || [])]; doc.how = (doc.how || '') + ' + sesli kayıtla eşleşti';
  await DB.del('docs', v.id);
}

/* ---------- Kişiselleştirme: isim ve yazı boyutu ---------- */
async function applyFontScale() { const s = (await DB.kget('fontScale')) || 1; document.body.style.zoom = s; }
