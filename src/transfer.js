/* ================= Şifreli taşıma dosyası (hastane <-> ev) =================
   AES-GCM 256, anahtar PBKDF2-SHA256 (310.000 tur) ile şifreden türetilir. Dosya: "ARSIV1" + tuz(16) + iv(12) + şifreli veri.
   İçerik: kayıtlar (evrak, enjeksiyon, talep) ve PDF'ler. Excel listesi taşınmaz (her bilgisayarda bir kez yüklenir). */
const TR_MAGIC = new TextEncoder().encode('ARSIV1');
async function trKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function exportTransfer(password, onp) {
  const docs = await DB.all('docs');
  const data = { app: 'arsivAsistani', kind: 'tasima', version: VERSION, date: new Date().toISOString(), docs, inj: await DB.all('inj'), reqs: await DB.all('reqs') };
  const z = new JSZip(); z.file('kayitlar.json', JSON.stringify(data));
  let i = 0; for (const d of docs) { const f = await DB.get('files', d.id); if (f) z.file(`pdf/${d.id}.pdf`, f.blob); if (++i % 50 === 0) onp && onp(`${i}/${docs.length} evrak hazırlandı…`); }
  onp && onp('Sıkıştırılıyor…');
  const plain = await z.generateAsync({ type: 'uint8array' });
  onp && onp('Şifreleniyor…');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await trKey(password, salt), plain));
  return new Blob([TR_MAGIC, salt, iv, ct], { type: 'application/octet-stream' });
}
async function importTransfer(file, password, onp) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(buf.slice(0, 6)) !== 'ARSIV1') throw new Error('Bu bir Arşiv Asistanı taşıma dosyası değil.');
  const salt = buf.slice(6, 22), iv = buf.slice(22, 34), ct = buf.slice(34);
  onp && onp('Şifre çözülüyor…');
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await trKey(password, salt), ct); } catch (e) { throw new Error('Şifre yanlış ya da dosya bozuk.'); }
  const z = await JSZip.loadAsync(plain);
  const data = JSON.parse(await z.file('kayitlar.json').async('string'));
  const stamp = r => r.updatedAt || r.createdAt || '';
  const res = { yeni: 0, guncel: 0, ayni: 0 };
  for (const [store, arr] of [['docs', data.docs], ['inj', data.inj], ['reqs', data.reqs]]) {
    for (const r of arr || []) {
      const cur = await DB.get(store, r.id);
      if (cur && stamp(cur) >= stamp(r)) { res.ayni++; continue; }
      cur ? res.guncel++ : res.yeni++;
      await DB.putMany(store, [r]);
      if (store === 'docs') { const f = z.file(`pdf/${r.id}.pdf`); if (f) await DB.put('files', { id: r.id, blob: new Blob([await f.async('uint8array')], { type: 'application/pdf' }) }); }
    }
  }
  await DB.kset('lastTransferIn', new Date().toISOString());
  return res;
}
async function transferUI(box) {
  box.innerHTML = `<h3>6. Hastane ↔ ev taşıma (şifreli dosya)</h3>
  <div class="warnbox">Hasta kayıtlarını hastane dışına çıkarmadan önce hastanenin bilgi işlem ya da KVKK sorumlusundan izin alın.</div>
  <p class="muted">Kayıtlar ve PDF'ler şifreli tek bir dosyaya yazılır. Dosyayı USB belleğe kopyalayın, öbür bilgisayarda <b>İçeri al</b> ile aynı şifreyle açın. Kayıtlar birleşir, aynı kayıt iki yerde değiştiyse en son değiştirilen kalır. Bir yerde silinen kayıt öbüründe silinmez. Şifreyi unutursanız dosya açılamaz.</p>
  <div class="row"><input type="password" id="tpw" placeholder="Şifre (en az 8 karakter)" data-nomic style="width:240px"><input type="password" id="tpw2" placeholder="Şifre tekrar" data-nomic style="width:200px">
  <button class="btn p" id="texp">Dışarı ver (eve götür / işe getir)</button></div>
  <div class="row" style="margin-top:10px"><label class="btn">İçeri al (taşıma dosyasını seç)<input type="file" id="timp" accept=".arsiv" style="display:none"></label><span id="tst" class="muted"></span></div>`;
  const st = t => $('#tst', box).textContent = t;
  $('#texp', box).onclick = async () => {
    const p = $('#tpw', box).value; if (p.length < 8) { toast('Şifre en az 8 karakter olmalı.'); return; }
    if (p !== $('#tpw2', box).value) { toast('Şifreler aynı değil.'); return; }
    try { const b = await exportTransfer(p, st); download(b, `ArsivAsistani_tasima_${fileDate(isoToday())}.arsiv`); st('Dosya indirildi. USB belleğe kopyalayın.'); $('#tpw', box).value = $('#tpw2', box).value = ''; }
    catch (e) { toast('Hazırlanamadı: ' + e.message); st(''); }
  };
  $('#timp', box).onchange = async e => {
    const f = e.target.files[0]; if (!f) return; const p = $('#tpw', box).value;
    if (!p) { toast('Önce dosyanın şifresini yukarıdaki kutuya yazın, sonra dosyayı seçin.', 6000); e.target.value = ''; return; }
    try { const r = await importTransfer(f, p, st); st(`Bitti: ${r.yeni} yeni, ${r.guncel} güncellenen kayıt (${r.ayni} zaten aynıydı).`); refreshBadges(); }
    catch (er) { toast(er.message, 6000); st(''); }
    e.target.value = '';
  };
}
