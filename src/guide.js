/* ================= Rehber: sayfa yardımı ve tanıtım turu ================= */
const PAGE_HELP = {
  home: ['Ana sayfa', ['Üstte bugünün özetini görürsünüz: kaç evrak işlendi, kaç tanesi kontrol bekliyor, hangi talebin günü yaklaştı.', 'Yapmak istediğiniz işin büyük düğmesine tıklayın.', 'Soldaki menüden de istediğiniz sayfaya geçebilirsiniz.']],
  process: ['PDF İşle', ['Evrakların zımbasını sökün, desteyi tarihlerine bakmadan olduğu gibi tarayın.', 'Taranan PDF dosyasını ortadaki kesikli kutuya sürükleyin (ya da kutuya tıklayıp dosyayı seçin).', 'Program barkodlu her sayfayı yeni hasta sayar, onamlı ve onamsız evrakları kendisi ayırır, isim ve tarihi okur. Bekleyin, ilerleme çubuğu dolacak.', 'Bitince "Kontrol bekleyenlere geç" düğmesi çıkarsa ona basın.']],
  review: ['Kontrol Et', ['Burada programın emin olamadığı evraklar sırayla gelir.', 'Soldaki etiket resmine bakın. İsim ve tarih doğruysa Enter\'a basın, yanlışsa düzeltip Enter\'a basın.', 'İsterseniz F2\'ye basıp "Ayşe Yılmaz, 1 Aralık 2026" gibi söyleyin, kutular dolar. Sonra "kaydet" deyin.', 'Aşağıdaki sayfalardan biri aslında başka bir hastaya aitse altındaki "Buradan ayır" düğmesine basın.']],
  voice: ['Sesle Kayıt', ['Barkodu olmayan evraklar için kullanılır.', '"Konuş" düğmesine basın ve evrakı okuyun: "Mehmet Öz, 3 Aralık 2026, kutu 4".', 'Kutular dolunca doğruysa Enter\'a basın ya da "kaydet" deyin.', '"Sürekli dinle" işaretliyse program her kayıttan sonra kendiliğinden tekrar dinler.']],
  search: ['Ara', ['Büyük kutuya ismin bir kısmını, protokol numarasını ya da tarihi yazın. Türkçe harf kullanmanız gerekmez.', 'Sonuçlar Excel dosyalarınızdan (her sonucun hangi dosyadan geldiği yazar), programdaki evraklardan, enjeksiyonlardan ve Drive klasöründen birlikte gelir.', '"Aç" ile evrakı görürsünüz. "Evrakını bul" Excel satırındaki hastanın evraklarını arar.', 'Birkaç evrakı işaretleyip "Tek PDF yap" derseniz hepsi tek dosyada birleşir.']],
  inj: ['Enjeksiyon', ['Hastanın adını yazın, doktorun yazdığı tarihi ve kaç gün iğne olacağını girip "Günleri oluştur"a basın.', 'Hasta geldikçe o günün "yapıldı" kutusunu işaretleyin. İsterseniz o günün onamını "Onam PDF ekle" ile ekleyin.', '"Kaydet"e basın.', 'Bir tarihte kimlerin iğnesi olduğunu görmek için alttaki "Tarihe göre bak" bölümünü kullanın.']],
  reqs: ['Talepler', ['Bir yerden evrak istendiğinde "Yeni talep"e basın, kimin istediğini, hangi hastayı ve son tarihi yazın.', '"Evrak ara ve ekle" ile hastanın evraklarını bulup işaretleyin, "Talebe ekle"ye basın.', '"Tek PDF yap" ile gönderilecek dosyayı hazırlayın.', 'Gönderince durumu "Gönderildi" yapıp kaydedin.']],
  days: ['Günler ve Yerler', ['Her gün ayrı satırda görünür. Bir güne tıklayın.', 'Evrakın durduğu klasör, kutu ve rafı yazıp "Yeri kaydet"e basın.', '"Kutu etiketi yazdır" ile kutunun üstüne yapıştıracağınız etiketi basabilirsiniz.']],
  settings: ['Ayarlar ve Yedek', ['"Excel dosyası ekle" ile Excel dosyalarınızı ekleyin, birden fazla olabilir. Dosyalarınız değişmez. Excel\'de yaptığınız değişiklikler kendiliğinden gelir.', 'Drive klasörünüzü buradan seçin (sadece okunur).', 'Haftada bir "Yedek al"a basın.', 'Evde kaldığınız yerden devam etmek için en alttaki "Hastane ↔ ev" bölümünü bir kez kurun: Drive\'da yeni, boş bir klasör, bir şifre. Evde aynı klasör ve aynı şifre. Sonra kendiliğinden eşitlenir.']],
  help: ['Yardım', ['Bu sayfada programın tamamı adım adım anlatılıyor.', 'Tanıtım turunu tekrar izlemek için üstteki düğmeye basın.']]
};
function pageHelpButton(p) {
  $$('.helpbtn').forEach(e => e.remove()); const h = PAGE_HELP[p]; if (!h) return;
  const b = document.createElement('button'); b.className = 'helpbtn noprint'; b.textContent = '❓ Bu sayfada ne yapılır?';
  b.onclick = () => {
    const box = modal(`<h3>${esc(h[0])}: ne yapılır?</h3><ol class="steps">${h[1].map(x => `<li>${esc(x)}</li>`).join('')}</ol><div class="row"><button class="btn p" id="hx">Anladım</button><button class="btn" id="htour">Tanıtım turunu başlat</button></div>`);
    $('#hx', box).onclick = closeModal; $('#htour', box).onclick = () => { closeModal(); startTour(); };
  };
  document.body.appendChild(b);
}
const TOUR = [
  [null, 'Hoş geldiniz! Bu kısa tur programı tanıtır. "İleri" ile devam edin, istediğiniz zaman "Turu kapat" diyebilirsiniz.'],
  ['process', 'Her gün buradan başlayın: taranan PDF\'i bu sayfaya sürüklersiniz, program hastaları ayırıp isim ve tarih verir.'],
  ['review', 'Programın emin olamadıkları buraya düşer. Kırmızı sayı kaç evrakın beklediğini gösterir. İsmi kontrol edip Enter\'a basmanız yeterli.'],
  ['voice', 'Barkodsuz evrakları sesle kaydetmek için: düğmeye basıp evrakı okuyun.'],
  ['search', 'Bir hastayı aramak için. İsmin bir kısmını yazmanız yeterli, Excel listesinde ve evraklarda birlikte arar.'],
  ['inj', 'Enjeksiyon onamları: doktorun yazdığı tarih ve bütün iğne günleri tek kayıtta durur.'],
  ['reqs', 'Gelen evrak isteklerini buraya yazın, evrakları tek PDF yapıp gönderin.'],
  ['days', 'Hangi günün evrakı hangi kutuda, buradan yazar ve bakarsınız.'],
  ['settings', 'Excel dosyalarını ekleme, yedek alma ve hastane ↔ ev eşitlemesi buradadır.'],
  ['help', 'Takıldığınızda her sayfanın üstündeki "❓ Bu sayfada ne yapılır?" düğmesine ya da bu Yardım sayfasına bakın. İyi çalışmalar!']
];
function startTour(i = 0) {
  $$('.tourpop').forEach(e => e.remove()); $$('.tourhl').forEach(e => e.classList.remove('tourhl'));
  if (i >= TOUR.length) { DB.kset('tourDone', true); return; }
  const [p, text] = TOUR[i];
  const pop = document.createElement('div'); pop.className = 'tourpop';
  pop.innerHTML = `<div class="muted" style="font-size:13px">${i + 1} / ${TOUR.length}</div><p>${esc(text)}</p><div class="row"><button class="btn p" id="tn">${i === TOUR.length - 1 ? 'Bitir' : 'İleri →'}</button>${i ? '<button class="btn" id="tb">← Geri</button>' : ''}<button class="btn" id="tx">Turu kapat</button></div>`;
  document.body.appendChild(pop);
  const target = p && $(`nav button[data-p="${p}"]`);
  if (target) { target.classList.add('tourhl'); const r = target.getBoundingClientRect(); pop.style.left = (r.right + 14) + 'px'; pop.style.top = Math.max(10, Math.min(window.innerHeight - 220, r.top - 10)) + 'px'; }
  else { pop.style.left = '50%'; pop.style.top = '30%'; pop.style.transform = 'translateX(-50%)'; }
  const cleanup = () => { pop.remove(); target && target.classList.remove('tourhl'); };
  $('#tn', pop).onclick = () => { cleanup(); startTour(i + 1); };
  if ($('#tb', pop)) $('#tb', pop).onclick = () => { cleanup(); startTour(i - 1); };
  $('#tx', pop).onclick = () => { cleanup(); DB.kset('tourDone', true); };
}
