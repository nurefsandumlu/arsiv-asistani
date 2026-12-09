// Gerçek taramaya benzetmek için: sayfaları resme çevir, hafif eğ, gürültü ekle, JPEG yap; 2. hastanın barkodunu boz
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path'); const fs = require('fs');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const page = await (await browser.newContext()).newPage();
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'ArsivAsistani.html'));
  await page.waitForTimeout(1000);
  const b64 = fs.readFileSync(path.join(__dirname, 'data', '2026.12.01.pdf')).toString('base64');
  const out = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([document.querySelector('#lib-pdfworker').textContent], { type: 'text/javascript' }));
    pdfjsLib.GlobalWorkerOptions.workerSrc = url;
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const nd = await PDFLib.PDFDocument.create();
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i); const vp = p.getViewport({ scale: 200 / 72 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: g, viewport: vp }).promise;
      const c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height; const g2 = c2.getContext('2d');
      g2.fillStyle = '#f4f2ee'; g2.fillRect(0, 0, c2.width, c2.height); g2.translate(c2.width / 2, c2.height / 2); g2.rotate((i % 2 ? 1 : -1) * 0.012); g2.translate(-c2.width / 2, -c2.height / 2); g2.drawImage(c, 0, 0);
      const im = g2.getImageData(0, 0, c2.width, c2.height); for (let k = 0; k < im.data.length; k += 4) { const n = (Math.random() - 0.5) * 50; im.data[k] += n; im.data[k + 1] += n; im.data[k + 2] += n; } g2.putImageData(im, 0, 0);
      if (i === 5) { g2.setTransform(1,0,0,1,0,0); g2.fillStyle = '#f4f2ee'; g2.fillRect(c2.width * 0.55, c2.height * 0.04, c2.width * 0.3, c2.height * 0.06); } // 2. hastanın barkodu yırtık/okunmaz
      const jpg = await new Promise(r => c2.toBlob(r, 'image/jpeg', 0.6));
      const img = await nd.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      nd.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
    }
    const b = await nd.save(); let s = ''; for (let k = 0; k < b.length; k += 32768) s += String.fromCharCode.apply(null, b.subarray(k, k + 32768)); return btoa(s);
  }, b64);
  fs.writeFileSync(path.join(__dirname, 'data', 'tarama_2026.12.01.pdf'), Buffer.from(out, 'base64'));
  console.log('ok');
  await browser.close();
})().catch(e => console.log('FAIL', e));
