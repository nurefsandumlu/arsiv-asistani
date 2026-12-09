// Hastane <-> ev eşitleme testi. "Drive" yerine iki ayrı tarayıcının kendi deneme klasörleri kullanılır, dosyalar aralarında kopyalanır (Drive'ın yaptığı gibi).
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const URL_ = process.argv[2] || 'http://127.0.0.1:8765/ArsivAsistani.html';
const results = []; const ok = (n, c, i = '') => results.push([c ? 'GEÇTİ' : 'KALDI', n, i]);
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const errs = [], net = [];
  const open = async () => { const p = await (await browser.newContext()).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('request', r => { if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:8765/')) net.push(r.url()); }); p.on('dialog', d => d.accept());
    await p.goto(URL_); await p.waitForSelector('text=Hoş geldiniz'); await p.click('#tx').catch(() => { }); return p; };
  const A = await open(), B = await open();
  const dir = (p, name) => p.evaluate(async n => { const r = await navigator.storage.getDirectory(); return !!(await r.getDirectoryHandle(n, { create: true })); }, name);
  const setup = (p, pw, dev) => p.evaluate(async ([pw, dev]) => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('esitleme'); try { await window.__arsiv.sySetup(d, pw, dev); return 'ok'; } catch (e) { return e.message; } }, [pw, dev]);
  const list = p => p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('esitleme'); const o = {}; for await (const [n, h] of d.entries()) { const b = new Uint8Array(await (await h.getFile()).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); o[n] = btoa(s); } return o; });
  const put = (p, files) => p.evaluate(async files => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('esitleme', { create: true }); for (const [n, s] of Object.entries(files)) { const fh = await d.getFileHandle(n, { create: true }); const w = await fh.createWritable(); await w.write(Uint8Array.from(atob(s), c => c.charCodeAt(0))); await w.close(); } }, files);
  const drive = async (from, to) => { const f = await list(from); await put(to, f); return Object.keys(f); };

  // Hastanede kayıtlar
  await A.evaluate(async () => { const { DB } = window.__arsiv; const pdf = await (await fetch('data:application/pdf;base64,' + btoa('%PDF-1.4 deneme'))).blob();
    await DB.put('docs', { id: 'd1', type: 'order', name: 'GÜLSÜM TARHANOĞLU', date: '2026-12-08', pageCount: 2, status: 'ok', batch: 'b1', order: 0, loc: { kutu: '4' }, createdAt: new Date().toISOString() }); await DB.put('files', { id: 'd1', blob: pdf });
    await DB.put('inj', { id: 'i1', name: 'GÜLSÜM TARHANOĞLU', prescribed: '2026-12-08', days: [{ date: '2026-12-08', done: true }] }); });
  // Yanlış klasörler reddediliyor
  await A.evaluate(async () => { const r = await navigator.storage.getDirectory(); const d = await r.getDirectoryHandle('dolu', { create: true }); const f = await d.getFileHandle('rapor.xlsx', { create: true }); const w = await f.createWritable(); await w.write('x'); await w.close();
    const ar = await r.getDirectoryHandle('arsiv', { create: true }); await window.__arsiv.DB.kset('driveHandle', ar); await ar.getDirectoryHandle('alt', { create: true }); });
  const r1 = await A.evaluate(async () => { const r = await navigator.storage.getDirectory(); try { await window.__arsiv.sySetup(await r.getDirectoryHandle('dolu'), 'sifre-1234', 'Hastane'); return 'kabul'; } catch (e) { return e.message; } });
  ok('Başka dosyalar olan klasöre yazmayı reddediyor', /başka dosyalar var/.test(r1), r1.slice(0, 60));
  const r2 = await A.evaluate(async () => { const r = await navigator.storage.getDirectory(); try { await window.__arsiv.sySetup(await (await r.getDirectoryHandle('arsiv')).getDirectoryHandle('alt'), 'sifre-1234', 'Hastane'); return 'kabul'; } catch (e) { return e.message; } });
  ok('Annenin arşiv (Drive) klasörünün içine yazmayı reddediyor', /arşiv \(Drive\) klasörünüzün/.test(r2), r2.slice(0, 60));
  const rf = await A.evaluate(async () => { const r = await navigator.storage.getDirectory(); const d = await r.getDirectoryHandle('dolu'); const n = []; for await (const [k] of d.entries()) n.push(k); return n.join(','); });
  ok('Reddedilen klasörde hiçbir şey değişmedi', rf === 'rapor.xlsx', rf);
  // Kurulum ve ilk gönderim
  await dir(A, 'esitleme'); ok('Hastanede kurulum', (await setup(A, 'sifre-1234', 'Hastane')) === 'ok');
  const s1 = await A.evaluate(() => window.__arsiv.syncNow(false)); ok('Hastane kayıtları şifreli klasöre yazdı', s1.push.files === 1 && s1.push.records === 2, JSON.stringify(s1));
  const fa = await list(A); const raw = Object.values(fa).map(s => Buffer.from(s, 'base64').toString('latin1')).join('');
  ok('Klasördeki dosyalarda hasta adı okunamıyor (şifreli)', !/TARHANO|GÜLSÜM|GULSUM|%PDF/.test(raw) && !/TARHANO/.test(Buffer.from(raw, 'latin1').toString('utf8')));
  // Ev
  const names = await drive(A, B);
  ok('Yanlış şifre reddediliyor', /Şifre yanlış/.test(await setup(B, 'yanlis-sifre', 'Ev')));
  ok('Evde aynı şifreyle kurulum', (await setup(B, 'sifre-1234', 'Ev')) === 'ok');
  const s2 = await B.evaluate(() => window.__arsiv.syncNow(false));
  const b1 = await B.evaluate(async () => { const { DB } = window.__arsiv; const d = await DB.get('docs', 'd1'); const f = await DB.get('files', 'd1'); return [d?.name, d?.loc?.kutu, f ? await f.blob.text() : null, !!(await DB.get('inj', 'i1'))]; });
  ok('Evde hastanedeki kayıtlar ve PDF geldi', b1[0] === 'GÜLSÜM TARHANOĞLU' && b1[1] === '4' && b1[2] === '%PDF-1.4 deneme' && b1[3], JSON.stringify(b1));
  ok('Gelen kayıtlar geri gönderilmiyor (gereksiz kopya yok)', s2.push.records === 0, JSON.stringify(s2.push));
  // Evde çalış: düzelt, sil, yeni talep
  await B.evaluate(async () => { const { DB } = window.__arsiv; const d = await DB.get('docs', 'd1'); d.loc.kutu = '7'; await DB.put('docs', d); await DB.del('inj', 'i1');
    await DB.put('reqs', { id: 'q1', from: 'Hukuk birimi', patient: 'tarhanoglu', what: 'Order', status: 'Açık', createdAt: new Date().toISOString() }); });
  const s3 = await B.evaluate(() => window.__arsiv.syncNow(false)); ok('Evdeki değişiklikler yazıldı', s3.push.records === 3, JSON.stringify(s3.push));
  await drive(B, A);
  const s4 = await A.evaluate(() => window.__arsiv.syncNow(false));
  const a1 = await A.evaluate(async () => { const { DB } = window.__arsiv; return [(await DB.get('docs', 'd1')).loc.kutu, !!(await DB.get('inj', 'i1')), !!(await DB.get('reqs', 'q1'))]; });
  ok('Ertesi gün hastanede evdeki değişiklikler var (düzeltme, silme, yeni talep)', a1[0] === '7' && !a1[1] && a1[2], JSON.stringify(a1) + ' ' + JSON.stringify(s4.pull));
  const s5 = await A.evaluate(() => window.__arsiv.syncNow(false)); ok('Tekrar eşitlemede boşuna dosya yazılmıyor', s5.push.files === 0 && s5.pull.yeni === 0);
  // Ekran
  await A.click('nav button[data-p="settings"]'); await A.waitForSelector('#synow'); ok('Ayarlar ekranında eşitleme "Açık" görünüyor', /Açık\. Bu bilgisayar: Hastane/.test(await A.textContent('#trbox')));
  await B.click('nav button[data-p="settings"]'); await B.waitForSelector('#synow'); await B.click('#synow'); await B.waitForFunction(() => /Bitti/.test(document.querySelector('#syst').textContent)); ok('"Şimdi eşitle" düğmesi', true);
  ok('Dışarıya bağlantı yok', net.length === 0, net.slice(0, 3).join(' '));
  ok('Tarayıcı hata mesajı yok', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(results.map(r => r.join(' | ')).join('\n')); console.log('TOPLAM', results.filter(r => r[0] === 'GEÇTİ').length, '/', results.length);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
