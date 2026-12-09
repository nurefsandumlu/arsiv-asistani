# Arşiv Asistanı

Hastane arşiv birimi için tarayıcıda çalışan yardımcı program.

- Taranan order PDF'lerini barkoda göre hasta hasta ayırır, isim ve tarih verir.
- Enjeksiyon onamlarını tüm işlem günleriyle tek kayıtta tutar.
- Excel listesinde ve Drive klasöründe (sadece okuyarak) Türkçe harf duyarsız arama yapar.
- Evrak yeri, talep defteri, hasta paketi PDF, yedekleme.

**Gizlilik:** Bu depoda hiçbir hasta verisi yoktur. Program hasta verisini yalnızca kullanıcının
tarayıcısında (IndexedDB) tutar; sayfadaki güvenlik kuralı (CSP) sayfanın dışarıya bağlantı
kurmasını engeller. Testlerdeki isimler uydurmadır.

## Geliştirme

```
npm install
node build.js        # dist/ArsivAsistani.html üretir, index.html olarak yayınlanır
node test/make.js    # uydurma test verisi üretir (test/data, depoya girmez)
```

Kaynak: `src/app.js`, `src/style.css`. Kütüphaneler (pdf.js, pdf-lib, zxing, tesseract.js, SheetJS, JSZip)
derleme sırasında sayfaya gömülür, internetten bir şey yüklenmez. zxing'in Code128 okuyucusundaki
dizi kaydırma hatası `build.js` içinde yamanır.
