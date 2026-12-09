// A'dan Z'ye test: her sayfa, her ana düğme. Uydurma verilerle.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path'); const fs = require('fs');
const D = p => path.join(__dirname, 'data', p);
const URL_ = process.argv[2] || 'file://' + path.join(__dirname, '..', 'dist', 'ArsivAsistani.html');
const results = []; const ok = (name, cond, info = '') => { results.push([cond ? 'GEÇTİ' : 'KALDI', name, info]); };
const waitDocs = async (pg, n, ms = 120000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await pg.evaluate(async () => (await window.__arsiv.DB.all('docs')).length)) === n) return; await new Promise(r => setTimeout(r, 500)); } throw new Error('evrak sayısı ' + n + ' olmadı'); };
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [], net = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('request', r => { if (!/^(file|blob|data):/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:8765/')) net.push(r.url()); });
  page.on('dialog', d => d.accept());
  const go = async p => { await page.click(`nav button[data-p="${p}"]`); await page.waitForTimeout(500); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, e.message.split('\n')[0]); } };
  await page.goto(URL_); await page.waitForSelector('text=Hoş geldiniz');
  // 1 Tur
  await step('Tanıtım turu', async () => { await page.waitForSelector('.tourpop'); for (let i = 0; i < 9; i++) await page.click('#tn'); const last = await page.textContent('.tourpop p'); await page.click('#tn'); ok('Tanıtım turu (10 adım)', /İyi çalışmalar/.test(last) && !(await page.$('.tourpop'))); });
  // 2 Yardım düğmesi her sayfada
  await step('Sayfa yardımı', async () => { let n = 0; for (const p of ['home', 'process', 'review', 'voice', 'search', 'inj', 'reqs', 'days', 'settings', 'help']) { await go(p); await page.click('.helpbtn'); await page.waitForSelector('#hx'); await page.click('#hx'); n++; } ok('Her sayfada "Bu sayfada ne yapılır?" (10 sayfa)', n === 10); });
  // 3 İsim
  await step('İsim', async () => { await go('home'); await page.fill('#unm', 'Test Kullanıcı'); await page.click('#unmok'); await page.waitForTimeout(400); ok('Ana sayfa isimli karşılama', /Hoş geldin Test Kullanıcı/.test(await page.textContent('h2'))); });
  // 4 Yazı boyutu
  await step('Yazı boyutu', async () => { await page.click('.fz[data-fz="1"]'); await page.waitForTimeout(200); const z = await page.evaluate(() => document.body.style.zoom); await page.click('.fz[data-fz="-1"]'); ok('Yazı boyutu A+/A−', z === '1.1'); });
  // 5 Excel
  await step('Excel', async () => { await go('settings'); await page.setInputFiles('#xf', D('liste.xlsx')); await page.waitForSelector('#xgo'); await page.click('#xgo'); await page.waitForSelector('.xlitem', { timeout: 120000 }); ok('Excel listesi yükleme', /3\.003 satır/.test(await page.textContent('main'))); });
  // 5b İkinci Excel dosyası, otomatik takipte (bilgisayardaki dosya yerine tarayıcının kendi deneme klasörü kullanılır)
  const mkXl = (rows) => page.evaluate(async (rows) => {
    const ws = XLSX.utils.aoa_to_sheet([['ADI', 'SOYADI', 'PROTOKOL', 'TARİH', 'KUTU'], ...rows]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Liste');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const root = await navigator.storage.getDirectory(); const fh = await root.getFileHandle('ek_liste.xlsx', { create: true });
    const w = await fh.createWritable(); await w.write(buf); await w.close(); window.__xlh = fh; return buf.byteLength;
  }, rows);
  await step('İkinci Excel', async () => {
    await mkXl([['Hatice', 'Demirkol', '7700101', '02.12.2026', '12'], ['Kemal', 'Uçaroğlu', '7700102', '02.12.2026', '12']]);
    await page.evaluate(async () => window.__arsiv.excelImport(await window.__xlh.getFile(), document.querySelector('#xmap'), window.__xlh));
    await page.waitForSelector('#xgo'); await page.click('#xgo'); await page.waitForFunction(() => document.querySelectorAll('.xlitem').length === 2, null, { timeout: 60000 });
    const t = await page.textContent('main');
    ok('Birden fazla Excel dosyası ekleme', /liste\.xlsx/.test(t) && /ek_liste\.xlsx/.test(t) && /Otomatik takipte/.test(t)); });
  await step('Excel otomatik güncelleme', async () => {
    await page.waitForTimeout(1200);
    const size = await mkXl([['Hatice', 'Demirkol', '7700101', '02.12.2026', '12'], ['Kemal', 'Uçaroğlu', '7700102', '02.12.2026', '12'], ['Selim', 'Karaaslan', '7700103', '03.12.2026', '13']]);
    const r = await page.evaluate(() => window.__arsiv.autoRefresh(false, true));
    await go('search'); await page.fill('#q', 'selim karaaslan'); await page.waitForTimeout(1200); const t = await page.textContent('#sr');
    ok('Excel\'e eklenen satır tekrar yüklemeden geldi', r.xl === 1 && /Excel: ek_liste\.xlsx \(1\)/.test(t), JSON.stringify(r));
    const after = await page.evaluate(async () => (await window.__xlh.getFile()).size); ok('Excel dosyasına hiçbir şey yazılmadı', after === size);
    const r2 = await page.evaluate(() => window.__arsiv.autoRefresh(false, true)); ok('Değişiklik yoksa tekrar okumuyor', r2.xl === 0);
    await page.fill('#q', 'demirkol'); await page.waitForTimeout(1000); ok('Aramada sonucun hangi Excel dosyasından geldiği yazıyor', /Excel: ek_liste\.xlsx/.test(await page.textContent('#sr')) && !/Excel: liste\.xlsx/.test(await page.textContent('#sr'))); });
  await step('Drive otomatik güncelleme', async () => {
    const n0 = await page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const d = await root.getDirectoryHandle('drive_deneme', { create: true }); const g = await d.getDirectoryHandle('2026-12', { create: true });
      const f = await g.getFileHandle('2026.12.01.pdf', { create: true }); const w = await f.createWritable(); await w.write('x'); await w.close();
      await window.__arsiv.DB.kset('driveHandle', d); window.__arsiv.DRIVE.handle = d; const r = await window.__arsiv.autoRefresh(false, true); return window.__arsiv.DRIVE.files.length; });
    const n1 = await page.evaluate(async () => { const root = await navigator.storage.getDirectory(); const d = await root.getDirectoryHandle('drive_deneme'); const g = await d.getDirectoryHandle('2026-12');
      const f = await g.getFileHandle('2026.12.02.pdf', { create: true }); const w = await f.createWritable(); await w.write('y'); await w.close(); await window.__arsiv.autoRefresh(false, true); return window.__arsiv.DRIVE.files.length; });
    await go('search'); await page.fill('#q', '2026.12.02'); await page.waitForTimeout(1000);
    ok('Drive klasörüne eklenen dosya kendiliğinden listeye girdi', n0 === 1 && n1 === 2 && /Drive klasörü \(1\)/.test(await page.textContent('#sr')), `${n0} -> ${n1}`);
    await page.fill('#q', '02.12.2026'); await page.waitForTimeout(1000); ok('"02.12.2026" yazınca Drive\'daki "2026.12.02.pdf" bulunuyor', /2026\.12\.02\.pdf/.test(await page.textContent('#sr'))); });
  await step('Eski sürümden geçiş', async () => {
    const pz = await (await browser.newContext()).newPage(); await pz.goto(URL_); await pz.waitForSelector('text=Hoş geldiniz');
    const r = await pz.evaluate(async () => { const A = window.__arsiv; await A.DB.kset('excelFiles', null); await A.DB.put('kv', { k: 'excelFiles', v: null });
      await A.DB.kset('excelMeta', { file: 'eski_liste.xlsx', sheet: 'S1', date: '2026-12-01', count: 1, map: ['ad', 'soyad', 'protokol'], headers: ['ADI', 'SOYADI', 'PROTOKOL'] });
      await A.DB.put('excel', { id: 5, row: 6, c: ['Nuri', 'Yalçınkaya', '5500100'], n: 'NURI YALCINKAYA 5500100' });
      const fs = await A.xlFiles(); A.XL.rows = null; A.XL.loading = null; await A.loadExcel(); return [fs.length, fs[0].name, A.XL.byProt.has('5500100')]; });
    ok('v1.3\'te yüklenen Excel listesi yeni sürümde de duruyor', r[0] === 1 && r[1] === 'eski_liste.xlsx' && r[2], JSON.stringify(r)); await pz.close(); });
  // 6 Sesli kayıt (eşleşme için önce)
  await step('Sesle kayıt', async () => { await go('voice'); await page.fill('#vn', 'Zeynep Kılıçoğlu'); await page.fill('#vd', '30.11.2026'); await page.fill('#vk', '9'); await page.click('#vsave'); await page.waitForTimeout(500); ok('Sesle Kayıt sayfası: kayıt ekleme', /ZEYNEP KILIÇOĞLU/.test(await page.textContent('main'))); });
  await step('Ses ayrıştırma', async () => { const p = await page.evaluate(() => window.__arsiv.parseSpoken('Ayşe Gül Çakırtaş bir aralık iki bin yirmi altı protokol 4100231 kutu 3')); ok('Konuşmadan isim/tarih/protokol/kutu çıkarma', p.name === 'AYŞE GÜL ÇAKIRTAŞ' && p.date === '2026-12-01' && p.protocol === '4100231' && p.kutu === '3'); });
  // 7 PDF işle (eğri/gürültülü, bir barkodu bozuk tarama)
  await step('PDF işle', async () => { await go('process'); await page.setInputFiles('#pfile', D('tarama_2026.12.01.pdf')); await page.waitForSelector('text=Oluşan dosyalar', { timeout: 300000 });
    const docs = await page.evaluate(async () => (await window.__arsiv.DB.all('docs')).filter(d => d.type !== 'sesli'));
    ok('PDF bölme ve isimlendirme', docs.length === 5, docs.map(d => d.name + ' ' + d.pageCount).join(', '));
    ok('Karışık tarihleri ayırma', new Set(docs.map(d => d.date)).size === 3);
    const z = docs.find(d => /ZEYNEP/.test(d.name)); ok('Taranan evrak sesli kayıtla eşleşti', z && z.loc.kutu === '9' && /sesli/.test(z.how));
    ok('Excel listesinden isim alma', docs.some(d => d.how === 'Excel listesinden')); });
  // 8 Kontrol: ayır, düzelt, birleştir, sil
  await step('Kontrol', async () => { await go('review'); await page.waitForSelector('[data-split="5"]'); await page.click('[data-split="5"]'); await waitDocs(page, 6);
    const n = await page.evaluate(async () => (await window.__arsiv.DB.all('docs')).find(d => /MEHMET/.test(d.name)));
    ok('"Buradan ayır" ve ayrılan parçanın etiketini okuma', !!n, n ? n.name : '');
    await page.waitForSelector('#rok'); await page.click('#rok'); await page.waitForTimeout(1200);
    await page.waitForSelector('#rmerge'); await page.click('#rmerge'); await page.waitForTimeout(2000);
    const docs = await page.evaluate(async () => (await window.__arsiv.DB.all('docs')).filter(d => d.type !== 'sesli'));
    const a = docs.find(d => /AYŞE/.test(d.name)); ok('"Önceki hastaya ekle" (birleştirme)', docs.length === 5 && a.pageCount === 6, `${docs.length} evrak, Ayşe ${a?.pageCount} sayfa`);
    await page.evaluate(async () => { const d = (await window.__arsiv.DB.all('docs')).find(x => /AYŞE/.test(x.name)); d.status = 'kontrol'; await window.__arsiv.DB.put('docs', d); });
    await go('review'); await page.waitForSelector('[data-split="5"]'); await page.click('[data-split="5"]'); await waitDocs(page, 6);
    await go('review'); await page.click('#rok'); await page.waitForTimeout(1000); await page.fill('#rn', 'MEHMET ŞÜKRÜ ÖZDEMİRCİ'); await page.fill('#rd', '01.12.2026'); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
    if (await page.$('#rok')) { await page.click('#rok'); await page.waitForTimeout(800); }
    const k = await page.evaluate(async () => (await window.__arsiv.DB.all('docs')).filter(d => d.status === 'kontrol').length);
    ok('Kontrol listesini Enter ile bitirme', k === 0, 'kalan ' + k); });
  // 9 Arama
  await step('Ara', async () => { await go('search'); await page.fill('#q', 'ayse cakirtas'); await page.waitForTimeout(1200); const t = await page.textContent('#sr');
    ok('Türkçe harfsiz arama (evrak + Excel)', /Sistemdeki evraklar \(1\)/.test(t) && /Excel: liste\.xlsx \(1\)/.test(t), t.slice(0, 300));
    await page.fill('#q', '30.11.2026'); await page.waitForTimeout(1000); ok('Tarihle arama', /Sistemdeki evraklar \(2\)/.test(await page.textContent('#sr')));
    await page.fill('#q', '01.12.2026'); await page.waitForTimeout(1000); const picks = await page.$$('.pick'); await picks[0].check(); await picks[1].check();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#pk')]); await dl.saveAs(D('t_paket.pdf'));
    ok('Hasta paketi (tek PDF)', fs.statSync(D('t_paket.pdf')).size > 10000);
    const [op] = await Promise.all([ctx.waitForEvent('page'), page.click('[data-open]')]); ok('Evrakı açma', !!op); await op.close(); });
  // 10 Enjeksiyon
  await step('Enjeksiyon', async () => { await go('inj'); await page.fill('#in', 'ZEYNEP KILIÇOĞLU'); await page.fill('#id', '01.12.2026'); await page.fill('#ic', '5'); await page.click('#igen');
    await page.check('.dk[data-i="0"]'); await page.setInputFiles('.df[data-i="2"]', D('enjeksiyon.pdf')); await page.waitForTimeout(800); await page.fill('#inote', '3. gün şişlik'); await page.click('#isave'); await page.waitForTimeout(800);
    await page.fill('#iq', '04.12.2026'); await page.click('#iqb'); await page.waitForTimeout(400); ok('Enjeksiyon: günler, onam ekleme, tarihe göre bulma', /ZEYNEP/.test(await page.textContent('#iqr')) && /📎/.test(await page.textContent('#iqr')));
    await go('search'); await page.fill('#q', 'kilicoglu 05.12.2026'); await page.waitForTimeout(1000); ok('Enjeksiyonu işlem gününden arama', /Enjeksiyon kayıtları \(1\)/.test(await page.textContent('#sr'))); });
  // 11 Talepler
  await step('Talepler', async () => { await go('reqs'); await page.click('#qnew'); await page.fill('#qf', 'Hukuk birimi'); await page.fill('#qp', 'kilicoglu'); await page.fill('#qw', 'Order ve onam'); await page.fill('#qu', '10.12.2026'); await page.click('#qsave'); await page.waitForTimeout(600);
    await page.click('#qfind'); await page.waitForTimeout(1500); const pk = await page.$$('.pick'); await pk[0].check(); await page.click('#pr'); await page.waitForSelector('#rok'); await page.click('#rok'); await page.waitForTimeout(800);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#qpk')]); ok('Talep: oluşturma, evrak ekleme, PDF hazırlama', !!dl.suggestedFilename());
    await page.selectOption('#qs', 'Gönderildi'); await page.click('#qsave'); await page.waitForTimeout(600); ok('Talep: Gönderildi işaretleme', /Gönderildi/.test(await page.textContent('main'))); });
  // 12 Günler
  await step('Günler', async () => { await go('days'); await page.click('[data-day="2026-12-01"]'); await page.fill('#lk', '2026-12'); await page.fill('#lu', '3'); await page.click('#lset'); await page.waitForTimeout(600);
    ok('Günler: toplu yer yazma', /Kutu 3/.test(await page.textContent('main')));
    const [dz] = await Promise.all([page.waitForEvent('download'), page.click('#dzip')]); ok('Günün PDF\'lerini zip indirme', !!dz);
    const [lp] = await Promise.all([ctx.waitForEvent('page'), page.click('#dlabel')]); ok('Kutu etiketi yazdırma', /01\.12\.2026/.test(await lp.content())); await lp.close();
    await go('days'); ok('Aylık özet', /2026-12/.test(await page.textContent('main'))); });
  // 13 Yedek ve geri yükleme
  await step('Yedek', async () => { await go('settings'); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bk')]); await dl.saveAs(D('t_yedek.zip')); ok('Yedek alma', fs.statSync(D('t_yedek.zip')).size > 10000);
    const p2 = await (await browser.newContext()).newPage(); await p2.goto(URL_); await p2.waitForSelector('text=Hoş geldiniz'); p2.on('dialog', d => d.accept());
    await p2.click('#tx').catch(() => { }); await p2.click('nav button[data-p="settings"]'); await p2.setInputFiles('#rs', D('t_yedek.zip')); await p2.waitForTimeout(3000);
    const n = await p2.evaluate(async () => [(await window.__arsiv.DB.all('docs')).length, (await window.__arsiv.DB.all('files')).length, (await window.__arsiv.DB.all('inj')).length]); ok('Yedekten geri yükleme (başka tarayıcı)', n[0] >= 6 && n[1] >= 6 && n[2] === 1, n.join('/')); await p2.close(); });
  // 14 Taşıma
  await step('Taşıma', async () => { await go('settings'); await page.click('#trbox summary'); await page.fill('#tpw', 'deneme-sifre-1'); await page.fill('#tpw2', 'deneme-sifre-1'); const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#texp')]); await dl.saveAs(D('t_tasima.arsiv'));
    const p3 = await (await browser.newContext()).newPage(); await p3.goto(URL_); await p3.waitForSelector('text=Hoş geldiniz'); await p3.click('#tx').catch(() => { }); await p3.click('nav button[data-p="settings"]'); await p3.click('#trbox summary');
    await p3.fill('#tpw', 'deneme-sifre-1'); await p3.setInputFiles('#timp', D('t_tasima.arsiv')); await p3.waitForFunction(() => /Bitti/.test(document.querySelector('#tst').textContent), null, { timeout: 60000 });
    ok('Hastane → ev şifreli taşıma', /yeni/.test(await p3.textContent('#tst')), await p3.textContent('#tst')); await p3.close(); });
  // 15 Ana sayfa özeti, yardım yazdırma
  await step('Ana sayfa', async () => { await go('home'); const s = await page.textContent('.sub'); ok('Ana sayfa günlük özet', /evrak işlediniz/.test(s), s); });
  await step('Mikrofon düğmeleri', async () => { await go('search'); ok('Yazı kutularında 🎤 düğmesi', (await page.$$('.mic')).length > 0); });
  await step('Excel listeden çıkarma', async () => { await go('settings'); const ids = await page.$$('[data-xdel]'); await ids[1].click(); await page.waitForFunction(() => document.querySelectorAll('.xlitem').length === 1, null, { timeout: 30000 });
    const n = await page.evaluate(async () => { await window.__arsiv.loadExcel(); return [window.__arsiv.XL.rows.length, (await window.__xlh.getFile()).size > 0]; }); ok('Excel dosyasını listeden çıkarma (dosya yerinde kalır)', n[0] === 3003 && n[1], n.join('/')); });
  ok('Dışarıya bağlantı yok (hasta verisi gitmiyor)', net.length === 0, net.slice(0, 3).join(' '));
  ok('Tarayıcı hata mesajı yok', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(results.map(r => r.join(' | ')).join('\n'));
  console.log('TOPLAM', results.filter(r => r[0] === 'GEÇTİ').length, '/', results.length);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
