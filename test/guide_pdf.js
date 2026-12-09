// Yazdırılabilir kılavuz: uydurma verilerle ekran resimleri alır ve PDF üretir
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path'); const fs = require('fs');
const D = p => path.join(__dirname, 'data', p);
const OUT = process.argv[2] || D('kilavuz.pdf');
(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 })).newPage();
  await page.goto('file://' + path.join(__dirname, '..', 'dist', 'ArsivAsistani.html'));
  await page.waitForSelector('text=Hoş geldiniz'); await page.waitForTimeout(900);
  const shot = async (name, clip) => { await page.waitForTimeout(500); const b = await page.screenshot(clip ? { clip } : {}); return 'data:image/png;base64,' + b.toString('base64'); };
  const S = {};
  S.tour = await shot('tour');
  await page.click('#tx');
  // Excel
  await page.click('nav button[data-p="settings"]'); await page.setInputFiles('#xf', D('liste.xlsx')); await page.waitForSelector('#xgo');
  S.excel = await shot('excel');
  await page.click('#xgo'); await page.waitForSelector('.xlitem', { timeout: 120000 });
  await page.click('nav button[data-p="home"]'); await page.fill('#unm', 'Nezihe'); await page.click('#unmok'); await page.waitForTimeout(500);
  // PDF işle
  await page.click('nav button[data-p="process"]'); S.process = await shot('process');
  await page.setInputFiles('#pfile', D('tarama_2026.12.01.pdf')); await page.waitForSelector('text=Oluşan dosyalar', { timeout: 300000 });
  S.processed = await shot('processed');
  await page.click('nav button[data-p="review"]'); await page.waitForSelector('[data-split="5"]'); await page.waitForTimeout(1500);
  S.review = await shot('review');
  await page.click('nav button[data-p="review"]'); await page.waitForTimeout(800);
  await page.click('.helpbtn'); S.helpbtn = await shot('helpbtn'); await page.click('#hx');
  await page.click('nav button[data-p="voice"]'); S.voice = await shot('voice');
  await page.click('nav button[data-p="search"]'); await page.fill('#q', 'ayse cakirtas'); await page.waitForTimeout(1200); S.search = await shot('search');
  await page.click('nav button[data-p="inj"]'); await page.fill('#in', 'ZEYNEP KILIÇOĞLU'); await page.fill('#id', '01.12.2026'); await page.fill('#ic', '5'); await page.click('#igen');
  await page.check('.dk[data-i="0"]'); await page.check('.dk[data-i="1"]'); S.inj = await shot('inj');
  await page.click('nav button[data-p="reqs"]'); await page.click('#qnew'); await page.fill('#qf', 'Hukuk birimi'); await page.fill('#qp', 'Zeynep Kılıçoğlu'); await page.fill('#qw', 'Order ve onam'); S.reqs = await shot('reqs');
  await page.click('nav button[data-p="settings"]'); await page.waitForSelector('#trbox h3'); await page.$eval('#trbox', e => e.scrollIntoView()); S.transfer = await shot('transfer');
  await page.click('nav button[data-p="home"]'); S.home = await shot('home');

  const sec = (n, title, img, steps, tip) => `<section><h2><span class="n">${n}</span>${title}</h2>${img ? `<img src="${img}">` : ''}<ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>${tip ? `<p class="tip">💡 ${tip}</p>` : ''}</section>`;
  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
  @page{size:A4;margin:14mm}body{font-family:"Segoe UI",Arial,sans-serif;color:#1d2733;font-size:13.5pt;line-height:1.45}
  h1{font-size:28pt;margin:0 0 4px;color:#16324f}.lead{font-size:14pt;color:#5b6876;margin:0 0 18px}
  section{page-break-inside:avoid;margin-bottom:22px}h2{font-size:18pt;color:#16324f;border-bottom:3px solid #1f6feb;padding-bottom:4px;margin:0 0 10px}
  .n{display:inline-block;background:#1f6feb;color:#fff;border-radius:50%;width:32px;height:32px;text-align:center;line-height:32px;margin-right:10px;font-size:15pt}
  img{display:block;max-width:100%;max-height:330px;margin:0 auto 8px;border:1px solid #ccd;border-radius:6px}li{margin-bottom:6px}.tip{background:#fff4d6;border-radius:8px;padding:8px 12px;margin:6px 0 0}
  .box{background:#e8f0fe;border-radius:10px;padding:12px 16px;margin-bottom:18px}.pb{page-break-before:always}
  </style></head><body>
  <h1>📁 Arşiv Asistanı – Kullanım Kılavuzu</h1><p class="lead">Masanızda dursun. Her bölüm tek bir işi adım adım anlatır.</p>
  <div class="box"><b>Programı açmak:</b> Chrome'u açın, yer imlerindeki <b>Arşiv Asistanı</b>'na tıklayın.<br>
  <b>Adres:</b> nurefsandumlu.github.io/arsiv-asistani<br>
  <b>Takıldığınızda:</b> Her sayfanın sağ üstündeki <b>❓ Bu sayfada ne yapılır?</b> düğmesine basın.</div>
  ${sec(1, 'Her sabah: taranan evrakları işlemek', S.processed, ['Orderların zımbasını sökün. <b>Tarihlere göre ayırmayın</b>, desteyi olduğu gibi tarayın.', 'Soldan <b>📄 PDF İşle</b>\'ye tıklayın.', 'Taranan PDF dosyasını kesikli kutuya sürükleyin.', 'İlerleme çubuğu dolunca program hastaları ayırmış, isim ve tarih vermiş olur. Karışık tarihler kendiliğinden kendi günlerine gider.'], 'Bir günlük 500-700 hastalık tarama biraz sürebilir. Bu sırada program açık kalsın.')}
  ${sec(2, 'Kontrol bekleyenler', S.review, ['Soldan <b>✅ Kontrol Et</b>\'e tıklayın. Kırmızı sayı kaç evrakın beklediğini gösterir.', 'Etiket resmine bakın. İsim ve tarih doğruysa <b>Enter</b>\'a basın, yanlışsa düzeltip Enter\'a basın.', 'İsterseniz <b>F2</b>\'ye basıp söyleyin: "Ayşe Yılmaz, 1 Aralık 2026". Sonra "kaydet" deyin.', 'Aşağıdaki sayfalardan biri başka hastaya aitse altındaki <b>Buradan ayır</b>\'a basın.'])}
  ${sec(3, 'Barkodsuz evrakları sesle kaydetmek', S.voice, ['Soldan <b>🎙️ Sesle Kayıt</b>\'a tıklayın.', '<b>Konuş</b>\'a basın, evrakı okuyun: "Mehmet Öz, 3 Aralık 2026, kutu 4".', 'Doğruysa Enter\'a basın. <b>Sürekli dinle</b> işaretliyse program her kayıttan sonra kendisi tekrar dinler.'], 'İlk kullanımda Chrome bir kez Türkçe dil paketi indirir. Sesiniz bilgisayardan dışarı gitmez.')}
  ${sec(4, 'Hasta aramak', S.search, ['Soldan <b>🔎 Ara</b>\'ya tıklayın.', 'İsmin bir kısmını, protokolü ya da tarihi yazın. Türkçe harf gerekmez: "ayse cakirtas".', '<b>Aç</b> ile evrakı görün. Birkaç evrakı işaretleyip <b>Tek PDF yap</b> derseniz hepsi tek dosya olur.'])}
  ${sec(5, 'Enjeksiyon onamı', S.inj, ['Soldan <b>💉 Enjeksiyon</b>\'a tıklayın.', 'Hasta adını, doktorun yazdığı tarihi ve gün sayısını yazıp <b>Günleri oluştur</b>\'a basın.', 'Hasta geldikçe o günün <b>yapıldı</b> kutusunu işaretleyin, <b>Kaydet</b>\'e basın.'], 'Hasta "4. gün şişti" derse, hangi tarihten ararsanız arayın bütün günler birlikte çıkar.')}
  ${sec(6, 'Evrak talepleri', S.reqs, ['Soldan <b>📨 Talepler</b> → <b>Yeni talep</b>.', 'Kim istedi, hangi hasta, son tarih yazın, <b>Kaydet</b>.', '<b>Evrak ara ve ekle</b> ile evrakları seçip <b>Talebe ekle</b>. Sonra <b>Tek PDF yap</b> ile gönderin.', 'Gönderince durumu <b>Gönderildi</b> yapın.'])}
  ${sec(7, 'Evde kaldığınız yerden devam etmek', S.transfer, ['Bir kez kurulur: Google Drive\'da <b>yeni, boş</b> bir klasör açın, adı "Arşiv Asistanı Eşitleme" olsun.', 'Hastanede: <b>⚙️ Ayarlar ve Yedek</b> sayfasının en altında "Hastane"yi seçin, şifreyi iki kez yazın, <b>Klasörü seç ve başlat</b> ile o klasörü seçin.', 'Evde: programı açın, aynı yerde "Ev"i seçin, <b>aynı şifreyi</b> yazıp aynı klasörü seçin.', 'Bundan sonra bir şey yapmanız gerekmez, kayıtlar kendiliğinden eşitlenir. Tarayıcı izin isterse sol menünün altındaki <b>İzin ver</b>\'e basın.'], 'Program sadece bu yeni klasöre şifreli dosya yazar, öbür Drive klasörlerinize dokunmaz. Şifreyi unutmayın. Evdeki bilgisayarda Excel dosyalarını bir kez eklemeniz gerekir.')}
  ${sec(8, 'İlk kurulum (bir kez)', S.excel, ['<b>⚙️ Ayarlar ve Yedek</b> → <b>Excel dosyası ekle</b>. Program sütunları tahmin eder, yanlış olanı düzeltip <b>Listeyi yükle</b>\'ye basın. Birden fazla Excel varsa her birini ekleyin. Excel\'de yaptığınız değişiklikler kendiliğinden gelir, dosyalarınız değişmez.', 'Drive klasörünüzü seçin (sadece okunur).', 'Ana sayfada adınızı yazın.'])}
  <section><h2><span class="n">!</span>Önemli</h2><ul>
  <li>Haftada bir <b>Ayarlar ve Yedek → Yedek al</b>'a basın, dosyayı USB'ye koyun.</li>
  <li>Tarayıcı geçmişini temizlerken <b>"çerezler ve site verileri"</b>ni işaretlemeyin, yoksa kayıtlar silinir.</li>
  <li>Hep aynı tarayıcıyı (Chrome) kullanın.</li>
  <li>Hasta bilgileri internete gönderilmez. Excel ve Drive düzeninize dokunulmaz.</li></ul></section>
  </body></html>`;
  const p2 = await browser.newPage(); await p2.setContent(html, { waitUntil: 'load' });
  await p2.pdf({ path: OUT, format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
  console.log('ok', OUT);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
