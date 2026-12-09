const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path');
const D = p => path.join(__dirname, 'data', p);
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--allow-file-access-from-files'] });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'ArsivAsistani.html'));
  await page.waitForSelector('text=Hoş geldiniz');
  await page.screenshot({ path: D('s1_home.png') });
  // Excel
  await page.click('nav button[data-p="settings"]');
  await page.setInputFiles('#xf', D('liste.xlsx'));
  await page.waitForSelector('#xgo', { timeout: 60000 });
  await page.screenshot({ path: D('s2_excelmap.png'), fullPage: true });
  const map = await page.$$eval('select[data-c]', s => s.map(x => x.value));
  console.log('excel map', map.join(','));
  await page.click('#xgo');
  await page.waitForSelector('text=Yüklü:', { timeout: 120000 });
  // PDF işle
  await page.click('nav button[data-p="process"]');
  const t0 = Date.now();
  await page.setInputFiles('#pfile', D('2026.12.01.pdf'));
  await page.waitForSelector('text=Oluşan dosyalar', { timeout: 300000 });
  console.log('process secs', (Date.now() - t0) / 1000);
  await page.screenshot({ path: D('s3_processed.png'), fullPage: true });
  const docs = await page.evaluate(async () => (await window.__arsiv.DB.all('docs')).map(d => [d.name, d.date, d.protocol, d.pageCount, d.status, d.how, (d.warn || []).join('/'), d.ocrText.replace(/\n/g, ' | ')]));
  console.log(JSON.stringify(docs, null, 1));
  // Kontrol
  await page.click('nav button[data-p="review"]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: D('s4_review.png'), fullPage: true });
  // Ara
  await page.click('nav button[data-p="search"]');
  await page.fill('#q', 'aysegul cakirtas');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: D('s5_search.png'), fullPage: true });
  console.log('search1', (await page.textContent('#sr')).slice(0, 400));
  await page.fill('#q', '1250000');
  await page.waitForTimeout(1200);
  console.log('search2', (await page.textContent('#sr')).slice(0, 300));
  await page.fill('#q', '30.11.2026');
  await page.waitForTimeout(1200);
  console.log('search3', (await page.textContent('#sr')).slice(0, 300));
  // Enjeksiyon
  await page.click('nav button[data-p="inj"]');
  await page.fill('#in', 'ZEYNEP KILIÇOĞLU');
  await page.fill('#id', '01.12.2026'); await page.fill('#ic', '5'); await page.click('#igen');
  await page.check('.dk[data-i="0"]'); await page.check('.dk[data-i="2"]');
  await page.fill('#inote', '3. gün kalçada şişlik şikayeti');
  await page.click('#isave'); await page.waitForTimeout(800);
  await page.fill('#iq', '03.12.2026'); await page.click('#iqb'); await page.waitForTimeout(500);
  await page.screenshot({ path: D('s6_inj.png'), fullPage: true });
  console.log('inj', (await page.textContent('#iqr')).slice(0, 300));
  await page.click('nav button[data-p="search"]');
  await page.fill('#q', 'kilicoglu 03.12.2026'); await page.waitForTimeout(1200);
  console.log('search4', (await page.textContent('#sr')).slice(0, 400));
  // Talepler
  await page.click('nav button[data-p="reqs"]'); await page.click('#qnew');
  await page.fill('#qf', 'Hukuk birimi'); await page.fill('#qp', 'Zeynep Kılıçoğlu'); await page.fill('#qw', 'Order ve onam'); await page.fill('#qu', '05.12.2026');
  await page.click('#qsave'); await page.waitForTimeout(600);
  await page.screenshot({ path: D('s7_req.png'), fullPage: true });
  // Günler
  await page.click('nav button[data-p="days"]'); await page.waitForTimeout(600);
  await page.screenshot({ path: D('s8_days.png'), fullPage: true });
  await page.click('nav button[data-p="home"]'); await page.waitForTimeout(600);
  await page.screenshot({ path: D('s9_home.png'), fullPage: true });
  console.log('ERRS', errs.join('\n'));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
