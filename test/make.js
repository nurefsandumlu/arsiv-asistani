// Sahte (uydurma) hasta verisiyle test PDF'i ve Excel üretir
const fs = require('fs'); const path = require('path');
const { PDFDocument, rgb } = require('pdf-lib'); const fontkit = require('@pdf-lib/fontkit');
const bwip = require('bwip-js'); const XLSX = require('xlsx');
const out = path.join(__dirname, 'data'); fs.mkdirSync(out, { recursive: true });
const P = [
  { ad: 'AYŞE GÜL', soyad: 'ÇAKIRTAŞ', prot: '4100231', tarih: '01.12.2026', dog: '14.03.1979', bolum: 'DOĞUM SERVİSİ', onam: true, inXl: true },
  { ad: 'MEHMET ŞÜKRÜ', soyad: 'ÖZDEMİRCİ', prot: '4100232', tarih: '01.12.2026', dog: '02.11.1960', bolum: 'CERRAHİ SERVİS', onam: false, inXl: false },
  { ad: 'ZEYNEP', soyad: 'KILIÇOĞLU', prot: '4100233', tarih: '30.11.2026', dog: '21.07.1990', bolum: 'ANESTEZİ', onam: true, inXl: false },
  { ad: 'HÜSEYİN', soyad: 'YAĞCIOĞLU', prot: '4100234', tarih: '30.11.2026', dog: '05.05.1955', bolum: 'KDS', onam: false, inXl: true },
  { ad: 'ELİF NUR', soyad: 'DEMİRTAŞ', prot: '4100235', tarih: '28.11.2026', dog: '30.01.2001', bolum: 'ÇOCUK SERVİSİ', onam: false, inXl: false, noBarcode: false },
  { ad: 'İSMAİL', soyad: 'ŞENGÜL', prot: '4100236', tarih: '01.12.2026', dog: '11.09.1971', bolum: 'DOĞUM SERVİSİ', onam: false, inXl: false },
];
(async () => {
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'));
  const bold = await doc.embedFont(fs.readFileSync('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'));
  const A4 = [595, 842];
  for (const p of P) {
    const png = await bwip.toBuffer({ bcid: 'code128', text: p.prot, scale: 3, height: 10, includetext: false });
    const img = await doc.embedPng(png);
    // sayfa 1: order + barkod etiketi
    let pg = doc.addPage(A4);
    pg.drawRectangle({ x: 300, y: 700, width: 265, height: 115, borderColor: rgb(0, 0, 0), borderWidth: 1 });
    pg.drawImage(img, { x: 345, y: 760, width: 150, height: 40 });
    pg.drawText(`${p.ad} ${p.soyad}`, { x: 340, y: 742, size: 12, font: bold });
    pg.drawText(`Prot: ${p.prot}   D.T: ${p.dog}`, { x: 340, y: 726, size: 9, font });
    pg.drawText(`Tarih: ${p.tarih}  ${p.bolum}`, { x: 340, y: 712, size: 9, font });
    pg.drawText('HEMŞİRE GÖZLEM VE ORDER FORMU', { x: 40, y: 660, size: 14, font: bold });
    for (let i = 0; i < 18; i++) pg.drawText(`${i + 1}. Order satırı ………………………… ilaç / doz / saat`, { x: 40, y: 620 - i * 26, size: 10, font });
    pg = doc.addPage(A4); pg.drawText('ORDER DEVAMI (arka sayfa)', { x: 40, y: 780, size: 14, font: bold });
    if (p.onam) {
      pg = doc.addPage(A4); pg.drawText('BİLGİLENDİRİLMİŞ ONAM FORMU', { x: 40, y: 780, size: 14, font: bold });
      for (let i = 0; i < 12; i++) pg.drawText('Hasta yapılacak işlem hakkında bilgilendirilmiştir…', { x: 40, y: 740 - i * 22, size: 10, font });
      pg = doc.addPage(A4); pg.drawText('ONAM FORMU – İMZA SAYFASI', { x: 40, y: 780, size: 14, font: bold });
    }
  }
  fs.writeFileSync(path.join(out, '2026.12.01.pdf'), await doc.save());
  // sahte Excel listesi: ad ve soyad ayrı sütunda, büyük numara (1E+06 sorunu)
  const rows = [['', 'ADI', 'SOYADI', 'NO', 'PROTOKOL', 'TARİH', 'BÖLÜM', 'KURUM', 'KLASÖR', 'KUTU', 'NOT']];
  for (let i = 0; i < 3000; i++) rows.push(['', ['ALİ', 'VELİ', 'AYSEL', 'KEMAL', 'SİBEL'][i % 5], ['YILMAZ', 'KAYA', 'DEMİR', 'ÇELİK', 'ŞAHİN'][i % 5], 1000 + i, 3000000 + i, new Date(2025, 5, 1 + (i % 28)), 'DOĞUM S', 'SGK', '2025-06', 20 + (i % 5), '']);
  rows.push(['', 'AYŞE GÜL', 'ÇAKIRTAŞ', 2021, 4100231, new Date(2026, 11, 1), 'DOĞUM S', 'SGK', '2026-12', 3, '1 aralık dosyası ile birleştirildi']);
  rows.push(['', 'HÜSEYİN', 'YAĞCIOĞLU', 2022, 4100234, new Date(2026, 10, 30), 'KDS', 'ÜCRETLİ HASTA', '2026-11', 7, '']);
  rows.push(['', 'TEST', 'BUYUKSAYI', 2023, 1250000, new Date(2025, 5, 14), 'ANESTEZİ', 'SGK', '2025-06', 21, '']);
  const ws = XLSX.utils.aoa_to_sheet(rows, { cellDates: true });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'SON KRONOLOJİK');
  XLSX.writeFile(wb, path.join(out, 'TEST ARŞİV LİSTESİ.xlsx'));
  // enjeksiyon onamı (tek sayfa)
  const d2 = await PDFDocument.create(); d2.registerFontkit(fontkit); const f2 = await d2.embedFont(fs.readFileSync('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'));
  d2.addPage(A4).drawText('ENJEKSİYON ONAM FORMU', { x: 40, y: 780, size: 14, font: f2 });
  fs.writeFileSync(path.join(out, 'enjeksiyon.pdf'), await d2.save());
  console.log('ok');
})();
