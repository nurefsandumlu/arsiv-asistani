/* ================= Hastane <-> ev otomatik eşitleme (şifreli klasör) =================
   Program, Drive'da YENİ ve AYRI bir klasöre (ör. "Arşiv Asistanı Eşitleme") şifreli küçük dosyalar yazar.
   Annenin kendi Drive klasörlerine dokunmaz: dolu ya da başka dosyalar içeren klasör, ve arşiv (Drive) klasörünün içi seçilemez.
   - anahtar.json: şifre doğrulama bilgisi (tuz + şifreli "ARSIV-OK"). Şifrenin kendisi hiçbir yere yazılmaz.
   - <cihaz>_<zaman>.arsiv: o bilgisayarda son eşitlemeden beri değişen kayıtlar + PDF'ler. "ARSIV2" + iv(12) + AES-GCM şifreli zip.
   Her bilgisayar sadece kendi dosyalarını yazar, öbürlerininkini okur. Anahtar, bilgisayarda dışarı alınamaz (non-extractable) olarak saklanır. */
const SY_MAGIC = new TextEncoder().encode('ARSIV2');
const SY = { busy: null, last: 0, status: '' };
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function syIsOurs(name) { return name === 'anahtar.json' || /\.arsiv$/i.test(name) || /\.tmp$|\.crswap$|^desktop\.ini$|^\.ds_store$/i.test(name); }
async function syReadJSON(dir, name) { try { return JSON.parse(await (await (await dir.getFileHandle(name)).getFile()).text()); } catch (e) { return null; } }
async function syWrite(dir, name, blob) { const fh = await dir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(blob); await w.close(); }
async function syHandle(ask = false) {
  const h = await DB.kget('syncHandle'); if (!h) return null;
  const o = { mode: 'readwrite' };
  if ((await h.queryPermission(o)) === 'granted') return h;
  if (ask && (await h.requestPermission(o)) === 'granted') return h;
  return null;
}
async function syEncrypt(key, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)); return new Blob([SY_MAGIC, iv, ct], { type: 'application/octet-stream' }); }
async function syDecrypt(key, buf) {
  if (new TextDecoder().decode(buf.slice(0, 6)) !== 'ARSIV2') throw new Error('tanınmayan dosya');
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(6, 18) }, key, buf.slice(18)));
}
/* Kurulum: klasörü kontrol et, şifreyi doğrula ya da ilk kez oluştur */
async function sySetup(dir, password, deviceName) {
  const drive = await DB.kget('driveHandle');
  if (drive && ((await drive.isSameEntry(dir)) || (await drive.resolve(dir)) !== null || (await dir.resolve(drive)) !== null)) throw new Error('Bu klasör arşiv (Drive) klasörünüzün kendisi, içi ya da onu içeren bir klasör. Lütfen Drive\'da yeni, boş bir klasör oluşturup onu seçin.');
  const others = []; for await (const [name, h] of dir.entries()) { if (h.kind === 'directory' || !syIsOurs(name)) others.push(name); }
  if (others.length) throw new Error(`Bu klasörde başka dosyalar var (ör. "${others[0]}"). Program sizin dosyalarınızın yanına yazmaz. Lütfen Drive'da yeni, boş bir klasör oluşturup onu seçin.`);
  let meta = await syReadJSON(dir, 'anahtar.json'); let key;
  if (meta) {
    key = await trKey(password, unb64(meta.salt));
    try { const ok = new TextDecoder().decode(await syDecrypt(key, unb64(meta.check))); if (ok !== 'ARSIV-OK') throw 0; } catch (e) { throw new Error('Şifre yanlış. Bu klasör başka bir şifreyle kurulmuş, ilk bilgisayarda yazdığınız şifreyi girin.'); }
  } else {
    const salt = crypto.getRandomValues(new Uint8Array(16)); key = await trKey(password, salt);
    const chk = new Uint8Array(await (await syEncrypt(key, new TextEncoder().encode('ARSIV-OK'))).arrayBuffer());
    meta = { app: 'arsivAsistani', v: 1, salt: b64(salt), check: b64(chk), created: new Date().toISOString() };
    await syWrite(dir, 'anahtar.json', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  }
  let dev = await DB.kget('deviceId'); if (!dev) { dev = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await DB.kset('deviceId', dev); }
  await DB.kset('syncHandle', dir); await DB.kset('syncKey', key); await DB.kset('deviceName', deviceName || 'Bilgisayar');
  await DB.kset('syncLastOut', ''); await DB.kset('syncSeen', {});
  return meta.created;
}
async function syStop() { for (const k of ['syncHandle', 'syncKey', 'syncLastOut', 'syncSeen']) await DB.del('kv', k); SY.last = 0; SY.status = ''; }
/* Bu bilgisayarda değişenleri yaz */
async function syPush(dir, key) {
  const since = (await DB.kget('syncLastOut')) || ''; const startedAt = new Date().toISOString();
  const dev = await DB.kget('deviceId'); const dname = await DB.kget('deviceName', '');
  const stamp = r => r.updatedAt || r.createdAt || '1970';
  const pick = arr => arr.filter(r => !r.syncFrom && stamp(r) > since);
  const docs = pick(await DB.all('docs')), inj = pick(await DB.all('inj')), reqs = pick(await DB.all('reqs'));
  const tombs = ((await DB.kget('tombs')) || []).filter(t => t.at > since);
  let n = 0;
  if (docs.length || inj.length || reqs.length || tombs.length) {
    /* büyük ilk eşitlemede dosyalar 150 evraklık parçalara bölünür */
    const parts = []; for (let i = 0; i < Math.max(1, docs.length); i += 150) parts.push(docs.slice(i, i + 150));
    for (let p = 0; p < parts.length; p++) {
      const z = new JSZip();
      z.file('kayitlar.json', JSON.stringify({ app: 'arsivAsistani', kind: 'esitleme', version: VERSION, from: dev, fromName: dname, date: startedAt, docs: parts[p], inj: p === 0 ? inj : [], reqs: p === 0 ? reqs : [], tombs: p === 0 ? tombs : [] }));
      for (const d of parts[p]) { const f = await DB.get('files', d.id); if (f) z.file(`pdf/${d.id}.pdf`, f.blob); const im = await DB.get('imgs', d.id); if (im) z.file(`img/${d.id}.txt`, im.img); }
      const blob = await syEncrypt(key, await z.generateAsync({ type: 'uint8array' }));
      await syWrite(dir, `${dev}_${Date.now().toString(36)}_${p}.arsiv`, blob); n++;
    }
  }
  await DB.kset('syncLastOut', startedAt);
  return { files: n, records: docs.length + inj.length + reqs.length + tombs.length };
}
/* Öbür bilgisayarın yazdıklarını oku ve birleştir */
async function syPull(dir, key) {
  const dev = await DB.kget('deviceId'); const seen = (await DB.kget('syncSeen')) || {};
  const names = []; for await (const [name, h] of dir.entries()) { if (h.kind === 'file' && /\.arsiv$/i.test(name) && !name.startsWith(dev + '_') && !seen[name]) names.push(name); }
  names.sort((a, b) => a.split('_')[1]?.localeCompare(b.split('_')[1] || '') || a.localeCompare(b));
  const stamp = r => r.updatedAt || r.createdAt || '';
  const res = { yeni: 0, guncel: 0, silinen: 0, hata: 0 };
  for (const name of names) {
    let z, data;
    try { const buf = new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()); z = await JSZip.loadAsync(await syDecrypt(key, buf)); data = JSON.parse(await z.file('kayitlar.json').async('string')); }
    catch (e) { res.hata++; console.warn('eşitleme dosyası okunamadı', name, e); continue; } /* Drive dosyayı henüz tam indirmemiş olabilir: sonra tekrar denenir */
    for (const [store, arr] of [['docs', data.docs], ['inj', data.inj], ['reqs', data.reqs]]) {
      for (const r of arr || []) {
        const cur = await DB.get(store, r.id);
        if (cur && stamp(cur) >= stamp(r)) continue;
        cur ? res.guncel++ : res.yeni++;
        r.syncFrom = data.from;
        await DB.putMany(store, [r]);
        if (store === 'docs') {
          const f = z.file(`pdf/${r.id}.pdf`); if (f) await DB.put('files', { id: r.id, blob: new Blob([await f.async('uint8array')], { type: 'application/pdf' }) });
          const im = z.file(`img/${r.id}.txt`); if (im) await DB.put('imgs', { id: r.id, img: await im.async('string') });
        }
      }
    }
    for (const t of data.tombs || []) {
      const cur = await DB.get(t.s, t.id);
      if (cur && stamp(cur) <= t.at) { await DB.del(t.s, t.id, true); if (t.s === 'docs') { await DB.del('files', t.id).catch(() => { }); await DB.del('imgs', t.id).catch(() => { }); } res.silinen++; }
    }
    seen[name] = 1; await DB.kset('syncSeen', seen);
  }
  if (res.yeni || res.guncel || res.silinen) await DB.kset('lastTransferIn', new Date().toISOString());
  return res;
}
async function syncNow(ask = false, pushOnly = false) {
  if (SY.busy) return SY.busy;
  SY.busy = (async () => {
    const key = await DB.kget('syncKey'); if (!key) return null;
    const dir = await syHandle(ask); if (!dir) { SY.status = 'izin'; AUTO.need = Math.max(AUTO.need, 1); autoBar(); return { izin: true }; }
    try {
      const pull = pushOnly ? { yeni: 0, guncel: 0, silinen: 0 } : await syPull(dir, key);
      const push = await syPush(dir, key);
      SY.last = Date.now(); SY.status = 'tamam';
      if (pull.yeni || pull.guncel || pull.silinen) { toast(`Öbür bilgisayardan ${pull.yeni} yeni, ${pull.guncel} güncellenen kayıt geldi.`, 5000); refreshBadges(); }
      autoBar();
      return { pull, push };
    } catch (e) { SY.status = 'hata'; console.warn('eşitleme', e); return { hata: e.message }; }
  })();
  try { return await SY.busy; } finally { SY.busy = null; }
}
async function syncUI(box) {
  const on = !!(await DB.kget('syncKey')); const dh = await DB.kget('syncHandle'); const dname = await DB.kget('deviceName', '');
  const fsOK = 'showDirectoryPicker' in window;
  box.innerHTML = `<h3>6. Hastane ↔ ev: kaldığınız yerden devam</h3>
  <div class="warnbox">Hasta kayıtlarını hastane dışına çıkarmadan önce hastanenin bilgi işlem ya da KVKK sorumlusundan izin alın.</div>
  ${on ? `<div class="note">✅ Açık. Bu bilgisayar: <b>${esc(dname)}</b> · klasör: <b>${esc(dh?.name || '')}</b> · son eşitleme: <b id="sylast">${SY.last ? hhmm(new Date(SY.last)) : 'henüz yok'}</b><br>
    Kayıtlarınız şifreli olarak bu klasöre kendiliğinden yazılır, öbür bilgisayardaki kayıtlar da kendiliğinden gelir. Bir şey yapmanız gerekmez.</div>
    <div class="row"><button class="btn p" id="synow">🔄 Şimdi eşitle</button><button class="btn" id="syoff">Bu bilgisayarda kapat</button><span id="syst" class="muted"></span></div>`
  : `<p class="muted">Bir kez kurulur, sonra kendiliğinden çalışır. <b>1)</b> Google Drive'da <b>yeni, boş</b> bir klasör açın, adı "Arşiv Asistanı Eşitleme" olsun. Program sadece bu klasöre yazar, öbür Drive klasörlerinize dokunmaz. <b>2)</b> Aşağıya bu bilgisayarın adını ve bir şifre yazın, "Klasörü seç ve başlat"a basın. <b>3)</b> Evde de programı açın, aynı klasörü seçip <b>aynı şifreyi</b> yazın. Kayıtlar ve PDF'ler gelir, kaldığınız yerden devam edersiniz.</p>
    <p class="muted">Klasördeki dosyalar şifrelidir: şifreyi bilmeyen (Google dahil) içini okuyamaz. Şifreyi unutursanız ilk bilgisayardaki kayıtlarınız yine durur, sadece eşitleme yeniden kurulur.</p>
    ${!fsOK ? '<div class="badbox">Bu tarayıcı klasör seçmeyi desteklemiyor. Lütfen Google Chrome ya da Microsoft Edge kullanın.</div>' : ''}
    <div class="row"><select id="syname"><option>Hastane</option><option>Ev</option></select>
    <input type="password" id="sypw" placeholder="Şifre (en az 8 karakter)" data-nomic style="width:220px"><input type="password" id="sypw2" placeholder="Şifre tekrar" data-nomic style="width:180px">
    <button class="btn p" id="syset" ${fsOK ? '' : 'disabled'}>Klasörü seç ve başlat</button></div><div id="syst" class="muted" style="margin-top:8px"></div>`}
  <details style="margin-top:14px"><summary class="muted">İnternet yoksa: USB ile taşıma (eski yöntem)</summary><div id="trbox2" style="margin-top:10px"></div></details>`;
  transferUI($('#trbox2', box));
  const st = t => { const e = $('#syst', box); if (e) e.textContent = t; };
  if ($('#syset', box)) $('#syset', box).onclick = async () => {
    const p = $('#sypw', box).value; if (p.length < 8) { toast('Şifre en az 8 karakter olmalı.'); return; }
    if (p !== $('#sypw2', box).value) { toast('Şifreler aynı değil.'); return; }
    let dir; try { dir = await window.showDirectoryPicker({ id: 'sync', mode: 'readwrite' }); } catch (e) { if (e.name !== 'AbortError') toast(e.message); return; }
    try { st('Kuruluyor…'); await sySetup(dir, p, $('#syname', box).value); st('İlk eşitleme yapılıyor, PDF sayısına göre birkaç dakika sürebilir…'); const r = await syncNow(false); toast(`Eşitleme açıldı.${r?.pull ? ` ${r.pull.yeni} kayıt geldi.` : ''}`, 6000); nav('settings'); }
    catch (e) { st(''); toast(e.message, 8000); }
  };
  if ($('#synow', box)) $('#synow', box).onclick = async () => { st('Eşitleniyor…'); const r = await syncNow(true); st(r?.hata ? 'Hata: ' + r.hata : r?.izin ? 'İzin verilmedi.' : `Bitti: ${r.pull.yeni} yeni, ${r.pull.guncel} güncellenen kayıt geldi, ${r.push.records} kayıt gönderildi.`); const l = $('#sylast', box); if (l && SY.last) l.textContent = hhmm(new Date(SY.last)); };
  if ($('#syoff', box)) $('#syoff', box).onclick = async () => { if (!confirm('Bu bilgisayarda eşitleme kapatılsın mı? Kayıtlarınız silinmez.')) return; await syStop(); nav('settings'); };
}
