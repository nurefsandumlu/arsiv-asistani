const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path'); const D = p => path.join(__dirname, 'data', p);
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 950 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'ArsivAsistani.html'));
  await page.waitForSelector('text=Hoş geldiniz'); await page.waitForTimeout(1000); await page.screenshot({ path: D('g_tour.png') }); await page.click('#tx').catch(()=>{});
  const r = await page.evaluate(() => {
    const A = window.__arsiv;
    return ['Ayşe Gül Çakırtaş, 1 Aralık 2026, protokol 4100231, kutu 3',
      'mehmet öz bir aralık iki bin yirmi altı',
      'zeynep kılıçoğlu dün protokol dört bir sıfır sıfır iki üç üç',
      'hüseyin yağcıoğlu 30.11.2026 not onam eksik',
      'elif demir on iki mart'].map(t => JSON.stringify(A.parseSpoken(t)));
  });
  console.log(r.join('\n'));
  await page.fill('#unm', 'Nezihe Yenigün'); await page.click('#unmok'); await page.waitForTimeout(600);
  console.log('home:', (await page.textContent('h2')), '|', (await page.textContent('.sub')));
  await page.click('.fz[data-fz="1"]'); await page.waitForTimeout(300);
  await page.click('nav button[data-p="voice"]'); await page.waitForTimeout(600);
  await page.fill('#vn', 'Ayşe Gül Çakırtaş'); await page.fill('#vd', '01.12.2026'); await page.fill('#vk', '3'); await page.click('#vsave'); await page.waitForTimeout(600);
  await page.screenshot({ path: D('v_voice.png'), fullPage: true });
  await page.click('nav button[data-p="process"]');
  await page.setInputFiles('#pfile', D('2026.12.01.pdf'));
  await page.waitForSelector('text=Oluşan dosyalar', { timeout: 300000 });
  const docs = await page.evaluate(async () => (await window.__arsiv.DB.all('docs')).map(d => [d.type, d.name, d.date, JSON.stringify(d.loc), d.how].join(' ; ')));
  console.log(docs.join('\n'));
  await page.click('nav button[data-p="review"]'); await page.waitForTimeout(800);
  await page.click('nav button[data-p="home"]'); await page.waitForTimeout(600);
  await page.screenshot({ path: D('v_home.png') });
  console.log('mics', await page.evaluate(() => 1));
  await page.click('nav button[data-p="settings"]'); await page.waitForTimeout(800);
  console.log('voice status:', (await page.textContent('main')).match(/Sesle giriş: [^.]+/)?.[0]);
  console.log('ERR', errs.join('\n'));
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
