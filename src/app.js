/* Arşiv Asistanı — tek dosyalık arşiv yardımcı programı
   Kural: Kullanıcının kendi Excel dosyasına ve Drive klasörüne ASLA yazılmaz.
   Excel sadece okunur (yüklenen kopyası tarayıcıda tutulur), Drive klasörü sadece "okuma" izniyle açılır. */
'use strict';
const VERSION = '1.4';
const VERSION_DATE = '09.12.2026';

/* ---------------- yardımcılar ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function toast(msg, ms = 3500) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => t.style.display = 'none', ms); }
function trUpper(s) { return String(s ?? '').toLocaleUpperCase('tr-TR'); }
/* Türkçe harf ve büyük/küçük harf farkını yok sayan normalleştirme */
function norm(s) {
  return trUpper(s).replace(/[İI]/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C')
    .replace(/[ÂÀÁ]/g, 'A').replace(/[ÎÌÍ]/g, 'I').replace(/[ÛÙÚ]/g, 'U').replace(/[^A-Z0-9]+/g, ' ').trim();
}
const digits = s => String(s ?? '').replace(/\D/g, '');
const pad = n => String(n).padStart(2, '0');
function isoToday() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; }
function fileDate(iso) { if (!iso) return 'TARIHSIZ'; const [y, m, d] = iso.split('-'); return `${y}.${m}.${d}`; }
function addDays(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function validISO(y, m, d) { y = +y; m = +m; d = +d; if (y < 100) y += 2000; if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null; const t = new Date(y, m - 1, d); if (t.getDate() !== d) return null; return `${y}-${pad(m)}-${pad(d)}`; }
/* Metindeki tarihleri bulur: 01.12.2026, 1/12/26, 2026-12-01, 2026.12.01 */
function findDates(text) {
  const out = []; const t = String(text || '');
  for (const m of t.matchAll(/(?<!\d)(\d{1,2})\s?[.\/\-]\s?(\d{1,2})\s?[.\/\-]\s?(\d{4}|\d{2})(?!\d)/g)) { const v = validISO(m[3], m[2], m[1]); if (v) out.push(v); }
  for (const m of t.matchAll(/(?<!\d)(\d{4})\s?[.\/\-]\s?(\d{1,2})\s?[.\/\-]\s?(\d{1,2})(?!\d)/g)) { const v = validISO(m[1], m[2], m[3]); if (v) out.push(v); }
  return out;
}
/* Dosya adından tarih: 2026.12.01.pdf, 2026.1201.pdf, 20261201, 01.12.2026 */
function dateFromFilename(name) {
  const n = String(name);
  let m = n.match(/(20\d{2})[.\-_ ]?(\d{2})[.\-_ ]?(\d{2})(?!\d)/); if (m) { const v = validISO(m[1], m[2], m[3]); if (v) return v; }
  const d = findDates(n); return d[0] || null;
}
/* Kullanıcının yazdığı tarihi (01.12.2026 / 1.12.26 / 2026-12-01) ISO'ya çevirir */
function parseUserDate(s) { const d = findDates(s); return d[0] || null; }
function safeName(s) { return trUpper(s).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || 'ISIMSIZ'; }
function docFileName(d) { return `${fileDate(d.date)}_${safeName(d.name || 'ISIMSIZ')}${d.protocol ? '_' + digits(d.protocol) : ''}.pdf`; }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
function openBlob(blob) { const u = URL.createObjectURL(blob); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 120000); }
function excelCellToStr(v) {
  if (v == null) return '';
  if (v instanceof Date) { if (isNaN(v)) return ''; return `${pad(v.getDate())}.${pad(v.getMonth() + 1)}.${v.getFullYear()}`; }
  if (typeof v === 'number') { if (Number.isInteger(v)) return v.toLocaleString('fullwide', { useGrouping: false }); return String(v); }
  return String(v).trim();
}

/* ---------------- veritabanı (tarayıcı içinde, bilgisayarda kalır) ---------------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('arsivAsistani', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        const docs = db.createObjectStore('docs', { keyPath: 'id' }); docs.createIndex('date', 'date'); docs.createIndex('status', 'status');
        db.createObjectStore('files', { keyPath: 'id' });
        db.createObjectStore('imgs', { keyPath: 'id' });
        db.createObjectStore('inj', { keyPath: 'id' });
        db.createObjectStore('reqs', { keyPath: 'id' });
        db.createObjectStore('excel', { keyPath: 'id' });
        db.createObjectStore('kv', { keyPath: 'k' });
      };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode = 'readonly') { return this.db.transaction(store, mode).objectStore(store); },
  p(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); },
  get(s, k) { return this.p(this.tx(s).get(k)); },
  all(s) { return this.p(this.tx(s).getAll()); },
  put(s, v) { if (s === 'docs' || s === 'inj' || s === 'reqs') { v.updatedAt = new Date().toISOString(); delete v.syncFrom; } return this.p(this.tx(s, 'readwrite').put(v)); },
  /* silinen kayıt öbür bilgisayarda da silinsin diye iz bırakılır */
  async del(s, k, noTomb = false) {
    if (!noTomb && (s === 'docs' || s === 'inj' || s === 'reqs')) { const t = (await this.kget('tombs')) || []; t.push({ s, id: k, at: new Date().toISOString() }); await this.kset('tombs', t.slice(-5000)); }
    return this.p(this.tx(s, 'readwrite').delete(k));
  },
  clear(s) { return this.p(this.tx(s, 'readwrite').clear()); },
  count(s) { return this.p(this.tx(s).count()); },
  byIndex(s, idx, v) { return this.p(this.tx(s).index(idx).getAll(v)); },
  putMany(s, arr) {
    return new Promise((res, rej) => { const t = this.db.transaction(s, 'readwrite'); const st = t.objectStore(s); for (const v of arr) st.put(v); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  },
  async kget(k, def = null) { const r = await this.get('kv', k); return r ? r.v : def; },
  kset(k, v) { return this.put('kv', { k, v }); }
};

/* ---------------- kütüphaneler ---------------- */
let pdfReady = false;
function initPdfJs() {
  if (pdfReady) return; pdfReady = true;
  const src = $('#lib-pdfworker').textContent;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  pdfjsLib.GlobalWorkerOptions.workerSrc = url;
  try { pdfjsLib.GlobalWorkerOptions.workerPort = new Worker(url); } catch (e) { console.warn('pdf worker', e); }
}
let ocrWorker = null;
async function getOcr() {
  if (ocrWorker) return ocrWorker;
  const b64 = $('#lib-tur').textContent.trim();
  const prefix = `(function(){var B=${JSON.stringify(b64)};var bytes=null;var of=self.fetch;self.fetch=function(u){if(String(u).indexOf('yerel.arsiv')>=0){if(!bytes){var s=atob(B);bytes=new Uint8Array(s.length);for(var i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);}return Promise.resolve(new Response(bytes));}return of.apply(self,arguments);};})();\n`;
  const src = prefix + $('#lib-tesscore').textContent + '\n;\n' + $('#lib-tessworker').textContent;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  ocrWorker = await Tesseract.createWorker('tur', 1, { workerPath: url, workerBlobURL: false, langPath: 'https://yerel.arsiv/tess', corePath: 'https://yerel.arsiv/core/x.js', gzip: true, cacheMethod: 'none' });
  await ocrWorker.setParameters({ tessedit_pageseg_mode: '6' });
  return ocrWorker;
}
const BARCODE_FORMATS = () => [ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.CODE_39, ZXing.BarcodeFormat.CODE_93, ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.ITF, ZXing.BarcodeFormat.CODABAR, ZXing.BarcodeFormat.QR_CODE, ZXing.BarcodeFormat.DATA_MATRIX, ZXing.BarcodeFormat.PDF_417];
let zxReaders = null;
function zxDecode(canvas, x, y, w, h, hard) {
  if (!zxReaders) {
    const mk = th => { const r = new ZXing.MultiFormatReader(); const hints = new Map(); hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, BARCODE_FORMATS()); if (th) hints.set(ZXing.DecodeHintType.TRY_HARDER, true); r.setHints(hints); return r; };
    zxReaders = { fast: mk(false), hard: mk(true) };
  }
  const g = canvas.getContext('2d', { willReadFrequently: true });
  x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.min(canvas.width - x, Math.round(w)); h = Math.min(canvas.height - y, Math.round(h));
  const d = g.getImageData(x, y, w, h).data; const lum = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  const src = new ZXing.RGBLuminanceSource(lum, w, h);
  const r = hard ? zxReaders.hard : zxReaders.fast;
  for (const Bin of [ZXing.HybridBinarizer]) {
    try { const res = r.decodeWithState(new ZXing.BinaryBitmap(new Bin(src))); if (res) { (res.getResultPoints() || []).forEach(p => { p.x += x; p.y += y; }); return res; } } catch (e) { /* yok */ }
  }
  return null;
}
/* Barkod okuma: önce hızlı, bulunamazsa daha dikkatli tarama.
   Not: zxing kütüphanesindeki Code128 hatası (barkodun solunda çizgi/yazı olunca okuyamama) derleme sırasında düzeltildi. */
function readBarcode(canvas) {
  return zxDecode(canvas, 0, 0, canvas.width, canvas.height, true);
}

/* ---------------- Excel listesi (salt okunur kopya) ---------------- */
const ROLES = { '': '— kullanma —', ad: 'Ad', soyad: 'Soyad', adsoyad: 'Ad Soyad (birlikte)', protokol: 'Protokol no', no: 'TC / Dosya no', tarih: 'Tarih', bolum: 'Bölüm', tip: 'Hasta tipi', klasor: 'Klasör / Ay', kutu: 'Kutu / Sayı', not: 'Not' };
const XL = { rows: null, files: null, byId: null, loading: null, byProt: null };
/* Birden fazla Excel dosyası. Her dosyanın kendi sütun eşleştirmesi var. Eski tek-dosya kaydı ('excelMeta') otomatik taşınır. */
async function xlFiles() {
  let fs = await DB.kget('excelFiles');
  if (!fs) {
    const o = await DB.kget('excelMeta');
    fs = o ? [{ id: 'eski', name: o.file, sheet: o.sheet, date: o.date, count: o.count, map: o.map, headers: o.headers || [], hdrIdx: null, auto: false }] : [];
    await DB.kset('excelFiles', fs);
  }
  return fs;
}
async function xlSaveFiles(changed) {
  /* arka planda başka bir işlem listeyi değiştirmiş olabilir: sadece değişenleri yaz */
  const cur = await xlFiles();
  for (const f of changed) { const i = cur.findIndex(x => x.id === f.id); if (i >= 0) cur[i] = f; }
  await DB.kset('excelFiles', cur);
}
const xlFid = r => r.f || 'eski';
async function loadExcel() {
  if (XL.rows) return XL.rows;
  if (XL.loading) return XL.loading;
  XL.loading = (async () => {
    XL.files = await xlFiles(); XL.byId = new Map(XL.files.map(f => [f.id, f]));
    const rows = (await DB.all('excel')).filter(r => XL.byId.has(xlFid(r)));
    XL.rows = rows; XL.byProt = new Map();
    for (const r of rows) { const pc = XL.byId.get(xlFid(r)).map.indexOf('protokol'); if (pc >= 0) { const p = digits(r.c[pc]); if (p) XL.byProt.set(p, r); } }
    return rows;
  })();
  return XL.loading;
}
function xlReset() { XL.rows = null; XL.loading = null; }
function xlMeta(r) { return XL.byId?.get(xlFid(r)) || null; }
function xlField(r, role) { const m = xlMeta(r)?.map || []; const vals = []; m.forEach((ro, i) => { if (ro === role && r.c[i]) vals.push(r.c[i]); }); return vals.join(' '); }
function xlName(r) { return (xlField(r, 'adsoyad') || [xlField(r, 'ad'), xlField(r, 'soyad')].join(' ')).trim(); }

/* ---------------- Drive klasörü (sadece okuma) ---------------- */
const DRIVE = { handle: null, files: null };
async function driveHandle(ask = false) {
  if (!DRIVE.handle) DRIVE.handle = await DB.kget('driveHandle');
  if (!DRIVE.handle) return null;
  const opts = { mode: 'read' };
  if ((await DRIVE.handle.queryPermission(opts)) === 'granted') return DRIVE.handle;
  if (ask && (await DRIVE.handle.requestPermission(opts)) === 'granted') return DRIVE.handle;
  return null;
}
async function driveFiles() { if (!DRIVE.files) DRIVE.files = (await DB.kget('driveIndex')) || []; return DRIVE.files; }
async function walkDir(dir, path, out, onp) {
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'directory') await walkDir(h, path + name + '/', out, onp);
    else { out.push({ path: path + name, name, n: norm(name.replace(/\.[a-z0-9]+$/i, '')) }); if (out.length % 200 === 0) onp && onp(out.length); }
  }
}
async function driveGetFile(path) {
  const root = await driveHandle(true); if (!root) throw new Error('Drive klasörüne izin verilmedi');
  const parts = path.split('/'); let d = root;
  for (let i = 0; i < parts.length - 1; i++) d = await d.getDirectoryHandle(parts[i]);
  const fh = await d.getFileHandle(parts[parts.length - 1]);
  return fh.getFile();
}

/* ---------------- Sistemin kendi klasörü (PDF'lerin kaydedildiği yer) ---------------- */
async function outHandle(ask = false) {
  const h = await DB.kget('outHandle'); if (!h) return null;
  const o = { mode: 'readwrite' };
  if ((await h.queryPermission(o)) === 'granted') return h;
  if (ask && (await h.requestPermission(o)) === 'granted') return h;
  return null;
}
async function writeToOut(root, relPath, blob) {
  const parts = relPath.split('/'); let d = root;
  for (let i = 0; i < parts.length - 1; i++) d = await d.getDirectoryHandle(parts[i], { create: true });
  const fh = await d.getFileHandle(parts[parts.length - 1], { create: true });
  const w = await fh.createWritable(); await w.write(blob); await w.close();
}
async function exportDocs(docs, silent) {
  const root = await outHandle(!silent); if (!root) { if (!silent) toast('Önce Ayarlar\'dan sistemin kendi klasörünü seçin.'); return 0; }
  let n = 0;
  for (const d of docs) {
    const f = await DB.get('files', d.id); if (!f) continue;
    const [y, m] = (d.date || '0000-00').split('-');
    await writeToOut(root, `${d.date ? y + '-' + m : 'TARIHSIZ'}/${fileDate(d.date)}/${docFileName(d)}`, f.blob);
    if (d.exportedAs && d.exportedAs !== docFileName(d)) { /* eski isimli kopya klasörde kalabilir; sistem silmez */ }
    d.exportedAs = docFileName(d); await DB.put('docs', d); n++;
  }
  return n;
}

/* ---------------- PDF işleme ---------------- */
const NAME_STOP = new Set(['PROTOKOL', 'PROT', 'TC', 'T', 'C', 'KIMLIK', 'TARIH', 'TARIHI', 'DOGUM', 'DOG', 'YAS', 'SGK', 'CINSIYET', 'BOLUM', 'DR', 'DOKTOR', 'HASTA', 'ADI', 'SOYADI', 'AD', 'SOYAD', 'NO', 'KURUM', 'POLIKLINIK', 'SERVIS', 'KABUL', 'GIRIS', 'BARKOD', 'HASTANESI', 'HASTANE', 'ERKEK', 'KADIN', 'YIL', 'AY', 'GUN', 'SAAT', 'DOSYA', 'ACIL', 'YATIS', 'ORDER', 'ONAM', 'FORM', 'FORMU', 'TEL', 'ADRES']);
function guessName(text) {
  const lines = String(text || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
  let best = null, bestScore = 0;
  for (let raw of lines) {
    let l = raw.replace(/(HASTA\s*)?AD[Iı]?\s*SOYAD[Iı]?\s*[:.]?/gi, ' ').replace(/[^A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = l.split(' ').filter(w => w.length >= 2 && !NAME_STOP.has(norm(w)));
    if (words.length < 2) continue;
    const letters = raw.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').length;
    const ratio = letters / Math.max(1, raw.replace(/\s/g, '').length);
    const upper = words.filter(w => w === trUpper(w)).length / words.length;
    const score = ratio * 2 + upper + Math.min(words.length, 4) * 0.3 - (words.length > 5 ? 1 : 0);
    if (score > bestScore) { bestScore = score; best = words.slice(0, 5).join(' '); }
  }
  return best ? { name: trUpper(best), score: bestScore } : null;
}
function chooseDate(dates, fallback) {
  const today = isoToday();
  const ok = [...new Set(dates)].filter(d => d <= addDays(today, 1) && d >= '2000-01-01');
  if (!ok.length) return null;
  if (fallback) { ok.sort((a, b) => Math.abs(new Date(a) - new Date(fallback)) - Math.abs(new Date(b) - new Date(fallback))); return ok[0]; }
  ok.sort(); return ok[ok.length - 1]; /* doğum tarihi değil, en yeni tarih */
}
function cropCanvas(src, x, y, w, h, scale = 1) {
  x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y)); w = Math.min(src.width - x, Math.floor(w)); h = Math.min(src.height - y, Math.floor(h));
  const c = document.createElement('canvas'); c.width = Math.max(1, w * scale); c.height = Math.max(1, h * scale);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
}
async function renderPage(pdf, i, width) {
  const page = await pdf.getPage(i);
  const vp0 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / vp0.width });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp }).promise; page.cleanup();
  return c;
}
/* Barkodun çevresini (etiketi) kesip yazıyı okur */
async function readLabel(canvas, bc, useOcr) {
  const pts = bc.getResultPoints() || [];
  let crop;
  if (pts.length) {
    const xs = pts.map(p => p.getX()), ys = pts.map(p => p.getY());
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    const bw = Math.max(maxx - minx, canvas.width * 0.12);
    crop = cropCanvas(canvas, minx - bw * 0.6, miny - bw * 0.55, bw * 2.2, (maxy - miny) + bw * 1.1, 1.6);
  } else crop = cropCanvas(canvas, 0, 0, canvas.width, canvas.height * 0.3, 1);
  let text = '', conf = 0;
  if (useOcr) {
    try { const w = await getOcr(); const r = await w.recognize(crop); text = r.data.text || ''; conf = r.data.confidence || 0; } catch (e) { console.warn('OCR', e); }
  }
  const small = cropCanvas(crop, 0, 0, crop.width, crop.height, Math.min(1, 520 / crop.width));
  return { text, conf, img: small.toDataURL('image/jpeg', 0.7) };
}

const JOB = { running: false, cancel: false };
async function processPdfFile(file, opts, onp) {
  initPdfJs();
  await loadExcel();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const n = pdf.numPages;
  const fileDateGuess = opts.date || dateFromFilename(file.name);
  const groups = []; let cur = null;
  const t0 = Date.now();
  for (let i = 1; i <= n; i++) {
    if (JOB.cancel) break;
    const c = await renderPage(pdf, i, 1700);
    const bc = readBarcode(c);
    const val = bc ? bc.getText().trim() : null;
    if (val && (!cur || cur.barcode !== val)) {
      const lab = await readLabel(c, bc, opts.ocr);
      cur = { pages: [i - 1], barcode: val, label: lab }; groups.push(cur);
    } else if (cur) cur.pages.push(i - 1);
    else { cur = { pages: [i - 1], barcode: null, label: null, orphan: true }; groups.push(cur); }
    c.width = c.height = 0;
    const el = (Date.now() - t0) / 1000; onp && onp(i, n, Math.round(el / i * (n - i)));
  }
  await pdf.destroy();
  /* her hasta için ayrı PDF */
  const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
  const created = [];
  const batch = uid();
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const nd = await PDFLib.PDFDocument.create();
    const pages = await nd.copyPages(src, g.pages); pages.forEach(p => nd.addPage(p));
    const out = await nd.save();
    const text = g.label?.text || '';
    let name = '', protocol = '', how = '', status = 'ok', warn = [];
    /* 1) barkod Excel listesindeki bir protokol numarasıyla eşleşiyor mu? */
    const bd = digits(g.barcode);
    let xr = bd && XL.byProt?.get(bd);
    if (!xr) for (const m of text.matchAll(/\d{5,12}/g)) { xr = XL.byProt?.get(m[0]); if (xr) break; }
    if (xr) { name = xlName(xr); protocol = digits(xlField(xr, 'protokol')); how = 'Excel listesinden'; }
    else {
      const gn = guessName(text);
      if (gn) { name = gn.name; how = 'etiketten okundu'; if (g.label.conf < 75 || gn.score < 2.6) { status = 'kontrol'; warn.push('İsim emin değil'); } }
      else { status = 'kontrol'; warn.push('İsim okunamadı'); }
      if (bd && bd.length >= 5) protocol = bd;
    }
    const xd = xr ? findDates(xlField(xr, 'tarih')) : [];
    let date = chooseDate(xd.length ? xd : findDates(text), fileDateGuess) || null;
    if (!date) { date = fileDateGuess || null; if (!date) { status = 'kontrol'; warn.push('Tarih okunamadı'); } else warn.push('Tarih dosyadan alındı'); }
    if (g.orphan) { status = 'kontrol'; warn = ['Barkodlu sayfa bulunamadı (sahipsiz sayfalar)']; name = ''; }
    const pc = g.pages.length;
    if (!g.orphan && pc !== 2 && pc !== 4) { status = 'kontrol'; warn.push(`${pc} sayfa (genelde 2 ya da 4 olur)`); }
    if (opts.forceReview) status = 'kontrol';
    const doc = {
      id: uid(), type: opts.type || 'order', name, protocol, barcode: g.barcode || '', date, pageCount: pc, hasOnam: pc >= 4,
      status, warn, how, ocrText: text.slice(0, 400), source: file.name, sourcePages: g.pages.map(p => p + 1), batch, order: gi,
      loc: { klasor: '', kutu: '', raf: '' }, note: '', createdAt: new Date().toISOString()
    };
    await matchVoiceRecord(doc);
    await DB.put('files', { id: doc.id, blob: new Blob([out], { type: 'application/pdf' }) });
    if (g.label?.img) await DB.put('imgs', { id: doc.id, img: g.label.img });
    await DB.put('docs', doc); created.push(doc);
  }
  return { created, pages: n, cancelled: JOB.cancel };
}

/* Elle ayrılan parçanın ilk sayfasındaki etiketi okuyup ismi/tarihi önceden doldurur */
async function autoReadDoc(doc, blob) {
  try {
    initPdfJs(); await loadExcel();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    const c = await renderPage(pdf, 1, 1700); await pdf.destroy();
    const bc = readBarcode(c);
    let text = '', img = null;
    if (bc) { const l = await readLabel(c, bc, true); text = l.text; img = l.img; doc.barcode = bc.getText(); }
    else { const w = await getOcr(); const top = cropCanvas(c, 0, 0, c.width, c.height * 0.3, 1); text = (await w.recognize(top)).data.text || ''; img = cropCanvas(top, 0, 0, top.width, top.height, Math.min(1, 520 / top.width)).toDataURL('image/jpeg', 0.7); }
    doc.ocrText = text.slice(0, 400);
    const bd = digits(doc.barcode); let xr = bd && XL.byProt?.get(bd);
    if (!xr) for (const m of text.matchAll(/\d{5,12}/g)) { xr = XL.byProt?.get(m[0]); if (xr) break; }
    if (xr) { doc.name = xlName(xr); doc.protocol = digits(xlField(xr, 'protokol')); }
    else { const gn = guessName(text); if (gn) doc.name = gn.name; if (bd.length >= 5) doc.protocol = bd; }
    const dt = chooseDate(findDates(text), doc.date); if (dt) doc.date = dt;
    if (img) await DB.put('imgs', { id: doc.id, img });
  } catch (e) { console.warn('autoRead', e); }
}

/* PDF parçalarını birleştir (hasta paketi) */
async function mergeBlobs(blobs) {
  const nd = await PDFLib.PDFDocument.create();
  for (const b of blobs) {
    const s = await PDFLib.PDFDocument.load(new Uint8Array(await b.arrayBuffer()), { ignoreEncryption: true });
    const ps = await nd.copyPages(s, s.getPageIndices()); ps.forEach(p => nd.addPage(p));
  }
  return new Blob([await nd.save()], { type: 'application/pdf' });
}

/* ---------------- arayüz çatısı ---------------- */
const PAGES = [
  ['home', '🏠 Ana Sayfa'], ['process', '📄 PDF İşle'], ['review', '✅ Kontrol Et'], ['voice', '🎙️ Sesle Kayıt'], ['search', '🔎 Ara'],
  ['inj', '💉 Enjeksiyon'], ['reqs', '📨 Talepler'], ['days', '🗂️ Günler ve Yerler'], ['settings', '⚙️ Ayarlar ve Yedek'], ['help', '❓ Yardım']
];
let current = 'home';
async function nav(p, arg) { SEARCH_REFRESH = null;
  current = p;
  $$('nav button[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  const m = $('main'); m.innerHTML = '<p class="muted">Yükleniyor…</p>'; m.scrollTop = 0;
  try { await VIEWS[p](m, arg); addMics(m); pageHelpButton(p); } catch (e) { console.error(e); m.innerHTML = `<div class="badbox">Bir hata oluştu: ${esc(e.message)}</div>`; }
  refreshBadges();
}
async function refreshBadges() {
  const k = (await DB.byIndex('docs', 'status', 'kontrol')).length;
  const reqs = (await DB.all('reqs')).filter(r => r.status !== 'Gönderildi').length;
  const set = (p, v) => { const b = $(`nav button[data-p="${p}"] .badge`); b.textContent = v; b.style.display = v ? '' : 'none'; };
  set('review', k); set('reqs', reqs);
}
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="box">${html}</div>`; m.style.display = 'flex'; return $('.box', m); }
function closeModal() { $('#modal').style.display = 'none'; $('#modal').innerHTML = ''; }

const VIEWS = {};

/* ---------- Ana sayfa ---------- */
VIEWS.home = async (m) => {
  const docs = await DB.all('docs');
  const today = isoToday();
  const k = docs.filter(d => d.status === 'kontrol').length;
  const todayN = docs.filter(d => (d.createdAt || '').slice(0, 10) === today).length;
  const reqs = (await DB.all('reqs')).filter(r => r.status !== 'Gönderildi');
  const late = reqs.filter(r => r.due && r.due < today).length;
  const lastBk = await DB.kget('lastBackup');
  const xfs = await xlFiles(); const xm = xfs.length ? { count: xfs.reduce((t, f) => t + (f.count || 0), 0) } : null;
  const uname = await DB.kget('userName');
  const dueSoon = reqs.filter(r => r.due && r.due >= today && r.due <= addDays(today, 1));
  const todayK = docs.filter(d => (d.createdAt || '').slice(0, 10) === today && d.status === 'kontrol').length;
  const summary = [todayN ? `bugün <b>${todayN}</b> evrak işlediniz` : 'bugün henüz evrak işlenmedi', k ? `<b>${k}</b> evrak kontrol bekliyor` : 'kontrol bekleyen evrak yok', dueSoon.length ? `<b>${dueSoon.length}</b> talebin son günü bugün ya da yarın` : '', late ? `<b style="color:#cf222e">${late}</b> talep gecikti` : ''].filter(Boolean);
  m.innerHTML = `
  <h2>${uname ? `Hoş geldin ${esc(uname)}` : 'Hoş geldiniz'}</h2><p class="sub">Bugün ${fmtDate(today)}. ${summary.join(', ').replace(/^./, c => c.toUpperCase())}.</p>
  ${!uname ? `<div class="note noprint"><div class="row"><span>Size isminizle hitap edelim: </span><input id="unm" placeholder="Adınız ve soyadınız" data-nomic style="width:260px"><button class="btn p s" id="unmok">Kaydet</button></div></div>` : ''}
  <div class="grid">
    <button class="big" data-go="process"><span class="ico">📄</span><b>Taranan PDF'i işle</b><span>Hasta hasta ayırır, isim ve tarih verir</span></button>
    <button class="big" data-go="search"><span class="ico">🔎</span><b>Hasta ara</b><span>İsim, protokol ya da tarih yazın</span></button>
    <button class="big" data-go="review"><span class="ico">✅</span><b>Kontrol bekleyenler</b><span>${k} evrak sizi bekliyor</span></button>
    <button class="big" data-go="inj"><span class="ico">💉</span><b>Enjeksiyon onamı</b><span>Bir kayda tüm iğne günlerini bağlayın</span></button>
    <button class="big" data-go="reqs"><span class="ico">📨</span><b>Evrak talepleri</b><span>${reqs.length} açık talep${late ? `, <b style="color:#cf222e">${late} gecikmiş</b>` : ''}</span></button>
    <button class="big" data-go="days"><span class="ico">🗂️</span><b>Günler ve yerler</b><span>Hangi gün, hangi kutuda</span></button>
    <button class="big" data-go="voice"><span class="ico">🎙️</span><b>Sesle hızlı kayıt</b><span>Evrakı okuyun, kayıt düşsün</span></button>
    <button class="big" data-go="settings" data-tr="1"><span class="ico">🏠</span><b>Hastane ↔ ev</b><span>Kaldığınız yerden devam etmek için kayıtları taşıyın</span></button>
  </div>
  <div class="card" style="margin-top:18px"><div class="row" style="gap:40px">
    <div><div class="stat">${docs.length}</div><div class="muted">sistemdeki hasta evrakı</div></div>
    <div><div class="stat">${todayN}</div><div class="muted">bugün işlenen</div></div>
    <div><div class="stat">${xm ? xm.count.toLocaleString('tr-TR') : '—'}</div><div class="muted">Excel listelerindeki satır${xfs.length > 1 ? ` (${xfs.length} dosya)` : ''}</div></div>
  </div></div>
  ${!xm ? `<div class="warnbox">Excel listeniz henüz yüklenmedi. <b>Ayarlar ve Yedek</b> sayfasından yükleyebilirsiniz. Excel dosyanız değiştirilmez, sadece okunur.</div>` : ''}
  ${!lastBk || lastBk < addDays(today, -7) ? `<div class="warnbox">Son 7 gündür yedek alınmadı. <a href="#" data-go="settings">Yedek almak için tıklayın</a>.</div>` : ''}`;
  $$('[data-go]', m).forEach(b => b.onclick = async e => { e.preventDefault(); await nav(b.dataset.go); if (b.dataset.tr) $('#trbox')?.scrollIntoView({ behavior: 'smooth' }); });
  if ($('#unmok')) $('#unmok').onclick = async () => { const v = $('#unm').value.trim(); if (!v) return; await DB.kset('userName', v); nav('home'); };
};

/* ---------- PDF işle ---------- */
VIEWS.process = async (m) => {
  const xm = (await xlFiles()).length;
  const dh = await DB.kget('driveHandle');
  m.innerHTML = `
  <h2>Taranan PDF'i işle</h2>
  <p class="sub">Tarayıcıdan çıkan PDF'i buraya bırakın. Program barkodlu her sayfayı yeni bir hastanın başlangıcı sayar, sonraki sayfaları (onam dahil) o hastaya ekler. Tarihleri ayırmanıza gerek yok, program barkod etiketinden okur.</p>
  <div class="card">
    <div class="row">
      <label class="f">Evrak türü<select id="ptype"><option value="order">Order evrakı</option><option value="enjeksiyon">Enjeksiyon onamı</option><option value="diger">Diğer</option></select></label>
      <label class="f">Tarih okunamazsa kullanılacak tarih (boş bırakılabilir)<input id="pdate" placeholder="ör. 01.12.2026" style="width:200px"></label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px;margin-top:18px"><input type="checkbox" id="pocr" checked> Etiketteki yazıyı oku (isim ve tarih için)</label>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px;margin-top:18px"><input type="checkbox" id="prev"> Hepsini tek tek kontrol etmek istiyorum</label>
    </div>
    ${!xm ? '<div class="note">İpucu: Excel listenizi yüklerseniz program barkod numarasını listede bulup ismi oradan, çok daha doğru alır.</div>' : ''}
    <div class="drop" id="drop" style="margin-top:12px"><div style="font-size:40px">📥</div><b>PDF dosyalarını buraya sürükleyin</b><br><span class="muted">ya da tıklayıp seçin (birden fazla dosya seçebilirsiniz)</span></div>
    <input type="file" id="pfile" accept="application/pdf" multiple style="display:none">
    ${dh ? `<div style="margin-top:12px"><button class="btn" id="fromDrive">Drive klasöründeki eski PDF'lerden seç</button> <span class="muted">Drive'daki dosyalar sadece okunur, değiştirilmez.</span></div>` : ''}
  </div>
  <div id="pout"></div>`;
  const drop = $('#drop'), inp = $('#pfile');
  drop.onclick = () => inp.click();
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); runFiles([...e.dataTransfer.files].filter(f => /pdf$/i.test(f.name))); };
  inp.onchange = () => runFiles([...inp.files]);
  if ($('#fromDrive')) $('#fromDrive').onclick = () => pickDrivePdfs(runFiles);
  async function runFiles(files) {
    if (!files.length || JOB.running) return;
    const opts = { type: $('#ptype').value, date: parseUserDate($('#pdate').value), ocr: $('#pocr').checked, forceReview: $('#prev').checked };
    JOB.running = true; JOB.cancel = false;
    const out = $('#pout');
    out.innerHTML = `<div class="card"><h3>İşleniyor…</h3><div id="pf" class="muted"></div><div class="prog" style="margin:10px 0"><div id="pb"></div></div><div id="pi" class="muted"></div><button class="btn r" id="pc" style="margin-top:10px">Durdur</button></div>`;
    $('#pc').onclick = () => { JOB.cancel = true; $('#pc').disabled = true; };
    const all = []; let pages = 0;
    try {
      for (let fi = 0; fi < files.length && !JOB.cancel; fi++) {
        $('#pf').textContent = `Dosya ${fi + 1}/${files.length}: ${files[fi].name}`;
        if (opts.ocr && !ocrWorker) $('#pi').textContent = 'Yazı okuma motoru hazırlanıyor (ilk seferde biraz sürer)…';
        const r = await processPdfFile(files[fi], opts, (i, n, eta) => { $('#pb').style.width = (i / n * 100) + '%'; $('#pi').textContent = `Sayfa ${i}/${n} — kalan süre yaklaşık ${eta > 90 ? Math.round(eta / 60) + ' dakika' : eta + ' saniye'}`; });
        all.push(...r.created); pages += r.pages;
      }
    } catch (e) { console.error(e); out.innerHTML = `<div class="badbox">Dosya işlenemedi: ${esc(e.message)}</div>`; JOB.running = false; return; }
    JOB.running = false;
    const exported = await exportDocs(all, true);
    const k = all.filter(d => d.status === 'kontrol').length;
    const byDay = {}; all.forEach(d => { byDay[d.date || 'Tarihsiz'] = (byDay[d.date || 'Tarihsiz'] || 0) + 1; });
    out.innerHTML = `<div class="card"><h3>${JOB.cancel ? 'Durduruldu' : 'Bitti'} ✔</h3>
      <p><b>${all.length}</b> hasta evrakı oluşturuldu (${pages} sayfa). ${k ? `<span class="tag t-w">${k} tanesi kontrol bekliyor</span>` : '<span class="tag t-ok">Hepsi okundu</span>'}</p>
      <p class="muted">Tarihlere göre: ${Object.entries(byDay).sort().map(([d, c]) => `<b>${d === 'Tarihsiz' ? d : fmtDate(d)}</b>: ${c}`).join(' · ')}</p>
      ${exported ? `<p class="muted">${exported} dosya sistemin klasörüne kaydedildi.</p>` : ''}
      <div class="row">${k ? '<button class="btn p" id="gor">Kontrol bekleyenlere geç</button>' : ''}<button class="btn" id="gday">Günlere göre gör</button></div></div>
      <div class="card"><h3>Oluşan dosyalar</h3>${docTable(all)}</div>`;
    if ($('#gor')) $('#gor').onclick = () => nav('review');
    $('#gday').onclick = () => nav('days');
    bindDocTable(out);
    refreshBadges();
  }
};
async function pickDrivePdfs(cb) {
  const files = (await driveFiles()).filter(f => /\.pdf$/i.test(f.name));
  const box = modal(`<h3>Drive klasöründeki PDF'ler</h3><p class="muted">İşlemek istediklerinizi seçin. Orijinal dosyalara dokunulmaz, sadece okunur. Hasta hasta ayrılmış kopyaları bu programın içinde oluşur.</p>
    <input id="dq" placeholder="Dosya adında ara (ör. 2026.12)" style="width:100%;margin-bottom:8px">
    <div class="tbl-wrap"><table><thead><tr><th></th><th>Dosya</th></tr></thead><tbody id="dl"></tbody></table></div>
    <div class="row" style="margin-top:12px"><button class="btn p" id="dok">Seçilenleri işle</button><button class="btn" id="dx">Vazgeç</button></div>`);
  const draw = () => { const q = norm($('#dq', box).value); $('#dl', box).innerHTML = files.filter(f => !q || norm(f.path).includes(q)).slice(0, 400).map(f => `<tr><td><input type="checkbox" value="${esc(f.path)}"></td><td>${esc(f.path)}</td></tr>`).join(''); };
  draw(); $('#dq', box).oninput = draw;
  $('#dx', box).onclick = closeModal;
  $('#dok', box).onclick = async () => {
    const paths = $$('#dl input:checked', box).map(i => i.value); if (!paths.length) return;
    try { const fs = []; for (const p of paths) fs.push(await driveGetFile(p)); closeModal(); cb(fs); } catch (e) { toast(e.message); }
  };
}
function statusTag(d) { return d.status === 'kontrol' ? `<span class="tag t-w">Kontrol</span>` : `<span class="tag t-ok">Tamam</span>`; }
function docTable(docs, extra = '') {
  if (!docs.length) return '<p class="muted">Kayıt yok.</p>';
  return `<div class="tbl-wrap"><table><thead><tr>${extra ? '<th></th>' : ''}<th>Tarih</th><th>Ad Soyad</th><th>Protokol</th><th>Sayfa</th><th>Yer</th><th>Durum</th><th></th></tr></thead><tbody>
  ${docs.map(d => `<tr>${extra ? `<td><input type="checkbox" class="dsel" value="${d.id}"></td>` : ''}<td>${fmtDate(d.date) || '—'}</td><td>${esc(d.name || '—')}</td><td>${esc(d.protocol)}</td><td>${d.pageCount}${d.hasOnam ? ' <span class="tag t-i">onamlı</span>' : ''}</td><td>${esc(locStr(d.loc))}</td><td>${statusTag(d)}</td>
  <td style="white-space:nowrap"><button class="btn s" data-open="${d.id}">Aç</button> <button class="btn s" data-edit="${d.id}">Düzelt</button></td></tr>`).join('')}</tbody></table></div>`;
}
function locStr(l) { if (!l) return ''; return [l.klasor && 'Klasör ' + l.klasor, l.kutu && 'Kutu ' + l.kutu, l.raf && 'Raf ' + l.raf].filter(Boolean).join(', '); }
function bindDocTable(root) {
  $$('[data-open]', root).forEach(b => b.onclick = async () => { const f = await DB.get('files', b.dataset.open); if (f) openBlob(f.blob); else toast('Bu kaydın PDF\'i yok (sesli kayıt). Düzelt\'ten PDF ekleyebilirsiniz.'); });
  $$('[data-edit]', root).forEach(b => b.onclick = () => nav('review', { id: b.dataset.edit }));
}

/* ---------- Kontrol et / düzelt ---------- */
VIEWS.review = async (m, arg) => {
  let list;
  if (arg?.id) list = [await DB.get('docs', arg.id)].filter(Boolean);
  else { list = await DB.byIndex('docs', 'status', 'kontrol'); list.sort((a, b) => String(a.batch).localeCompare(String(b.batch)) || (a.order || 0) - (b.order || 0)); }
  if (!list.length) { m.innerHTML = `<h2>Kontrol bekleyen evrak yok 🎉</h2><p class="sub">Programın emin olamadığı evraklar burada sıraya girer.</p>`; return; }
  let idx = 0;
  await loadExcel();
  const show = async () => {
    const d = list[idx];
    const im = await DB.get('imgs', d.id);
    m.innerHTML = `
    <h2>${arg?.id ? 'Kaydı düzelt' : 'Kontrol et'} <span class="muted" style="font-size:18px">${arg?.id ? '' : `(${idx + 1} / ${list.length})`}</span></h2>
    <p class="sub">${d.warn?.length ? d.warn.map(w => `<span class="tag t-w">${esc(w)}</span>`).join(' ') : ''} <span class="muted">Kaynak: ${esc(d.source)}, sayfa ${d.sourcePages?.join(', ')}</span></p>
    <div class="row" style="align-items:flex-start;gap:24px">
      <div style="flex:1;min-width:320px">
        ${im ? `<img class="labelimg" src="${im.img}"><div class="muted" style="font-size:13px">Barkod etiketi</div>` : '<div class="muted">Etiket görüntüsü yok, aşağıdaki sayfalara bakın.</div>'}
      </div>
      <div class="card" style="flex:1;min-width:340px">
        <div class="ac"><label class="f">Ad Soyad<input id="rn" value="${esc(d.name)}" autocomplete="off"></label><div class="ac-list" id="rac" style="display:none"></div></div>
        <div class="row" style="margin-top:10px">
          <label class="f">Tarih<input id="rd" value="${fmtDate(d.date)}" placeholder="01.12.2026" style="width:150px"></label>
          <label class="f">Protokol<input id="rp" value="${esc(d.protocol)}" style="width:160px"></label>
          <label class="f">Tür<select id="rt">${[['order', 'Order'], ['enjeksiyon', 'Enjeksiyon onamı'], ['diger', 'Diğer']].map(([v, t]) => `<option value="${v}" ${d.type === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>
        <div class="row" style="margin-top:10px">
          <label class="f">Klasör<input id="lk" value="${esc(d.loc?.klasor)}" style="width:110px"></label>
          <label class="f">Kutu<input id="lu" value="${esc(d.loc?.kutu)}" style="width:90px"></label>
          <label class="f">Raf<input id="lr" value="${esc(d.loc?.raf)}" style="width:90px"></label>
        </div>
        <label class="f" style="margin-top:10px">Not<input id="rnote" value="${esc(d.note)}"></label>
        <div class="row" style="margin-top:14px">
          <button class="btn p" id="rvoice" title="Kısayol: F2">🎤 Sesle doldur (F2)</button>
          <button class="btn g" id="rok">✔ Kaydet${arg?.id ? '' : ' ve sonraki'} (Enter)</button>
          ${!arg?.id ? '<button class="btn" id="rskip">Atla</button>' : ''}
          <button class="btn" id="ropen">PDF'i aç</button>
          <button class="btn" id="rmerge" title="Barkodu okunamadığı için ayrı düşen sayfaları önceki hastaya ekler">Önceki hastaya ekle</button>
          <button class="btn r" id="rdel">Sil</button>
        </div>
        ${d.ocrText ? `<details style="margin-top:10px"><summary class="muted">Etiketten okunan yazı</summary><pre style="white-space:pre-wrap;font-size:13px">${esc(d.ocrText)}</pre></details>` : ''}
      </div>
    </div>
    <div class="card"><h3>Sayfalar <span class="muted" style="font-size:14px;font-weight:400">Bir sayfa aslında yeni bir hastaya aitse altındaki "Buradan ayır" düğmesine basın.</span></h3><div class="thumbs" id="th">Yükleniyor…</div></div>`;
    const f = await DB.get('files', d.id);
    if (f) drawThumbs(f.blob, $('#th'), d);
    else { $('#th').innerHTML = `<p class="muted">Bu kaydın PDF'i yok.</p><label class="btn">PDF ekle<input type="file" id="addpdf" accept="application/pdf" style="display:none"></label>`;
      $('#addpdf').onchange = async e => { const fl = e.target.files[0]; if (!fl) return; await DB.put('files', { id: d.id, blob: fl }); d.hasFile = true; try { initPdfJs(); const pp = await pdfjsLib.getDocument({ data: new Uint8Array(await fl.arrayBuffer()) }).promise; d.pageCount = pp.numPages; d.hasOnam = d.pageCount >= 4; await pp.destroy(); } catch (er) { } await DB.put('docs', d); toast('PDF eklendi.'); nav('review', arg); }; }
    const rn = $('#rn'), rac = $('#rac');
    rn.focus(); rn.select();
    rn.oninput = () => {
      const q = norm(rn.value); if (q.length < 3 || !XL.rows?.length) { rac.style.display = 'none'; return; }
      const toks = q.split(' '); const hits = [];
      for (const r of XL.rows) { if (toks.every(t => r.n.includes(t))) { hits.push(r); if (hits.length >= 12) break; } }
      rac.innerHTML = hits.map((r, i) => `<div data-i="${i}">${esc(xlName(r))} <span class="muted">${esc(xlField(r, 'protokol'))} ${esc(xlField(r, 'tarih'))} ${esc(xlField(r, 'bolum'))}</span></div>`).join('');
      rac.style.display = hits.length ? '' : 'none';
      $$('div', rac).forEach(el => el.onclick = () => { const r = hits[+el.dataset.i]; rn.value = trUpper(xlName(r)); $('#rp').value = digits(xlField(r, 'protokol')); const dd = findDates(xlField(r, 'tarih'))[0]; if (dd) $('#rd').value = fmtDate(dd); rac.style.display = 'none'; });
    };
    const save = async () => {
      const dt = parseUserDate($('#rd').value);
      if (!rn.value.trim()) { toast('Lütfen ad soyad yazın.'); rn.focus(); return false; }
      if (!dt) { toast('Tarihi 01.12.2026 şeklinde yazın.'); $('#rd').focus(); return false; }
      if (f) d.hasFile = true;
      Object.assign(d, { name: trUpper(rn.value.trim()), date: dt, protocol: digits($('#rp').value), type: $('#rt').value, note: $('#rnote').value, status: 'ok', warn: [], how: d.how || 'elle girildi', loc: { klasor: $('#lk').value.trim(), kutu: $('#lu').value.trim(), raf: $('#lr').value.trim() } });
      await DB.put('docs', d); await DB.del('imgs', d.id).catch(() => { });
      exportDocs([d], true);
      return true;
    };
    const next = () => { if (arg?.id) { toast('Kaydedildi.'); history.length; nav('search'); return; } list.splice(idx, 1); if (idx >= list.length) idx = 0; if (!list.length) nav('review'); else show(); refreshBadges(); };
    $('#rok').onclick = async () => { if (await save()) next(); };
    m.onkeydown = async e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && rac.style.display === 'none') { e.preventDefault(); if (await save()) next(); } };
    if ($('#rskip')) $('#rskip').onclick = () => { idx = (idx + 1) % list.length; show(); };
    $('#ropen').onclick = () => f ? openBlob(f.blob) : toast('PDF yok.');
    const voiceFill = async () => {
      try {
        const txt = await listenOnce(on => { $('#rvoice').textContent = on ? '⏹ Dinliyor…' : '🎤 Sesle doldur (F2)'; }); if (!txt) return;
        if (/^(KAYDET|TAMAM|EVET|ONAYLA)$/.test(norm(txt))) { if (await save()) next(); return; }
        const p = parseSpoken(txt);
        if (p.name) rn.value = p.name; if (p.date) $('#rd').value = fmtDate(p.date); if (p.protocol) $('#rp').value = p.protocol;
        if (p.kutu) $('#lu').value = p.kutu; if (p.raf) $('#lr').value = p.raf; if (p.klasor) $('#lk').value = p.klasor; if (p.note) $('#rnote').value = p.note;
        toast('Duyulan: "' + txt + '". Doğruysa "kaydet" deyin ya da Enter\'a basın.', 6000);
      } catch (e) { }
    };
    $('#rvoice').onclick = () => VOICE.active ? stopListening() : voiceFill();
    m.onkeyup = e => { if (e.key === 'F2') { e.preventDefault(); $('#rvoice').click(); } };
    $('#rdel').onclick = async () => { if (!confirm('Bu evrak programdan silinsin mi? (Orijinal tarama dosyanız etkilenmez.)')) return; await DB.del('docs', d.id); await DB.del('files', d.id); await DB.del('imgs', d.id).catch(() => { }); arg?.id ? nav('search') : next(); };
    $('#rmerge').onclick = async () => {
      const all = (await DB.all('docs')).filter(x => x.batch === d.batch && x.order < d.order).sort((a, b) => b.order - a.order);
      const prev = all[0]; if (!prev) { toast('Bu taramada önceki hasta yok.'); return; }
      if (!confirm(`Bu ${d.pageCount} sayfa "${prev.name || 'isimsiz'}" (${fmtDate(prev.date)}) evrakının sonuna eklensin mi?`)) return;
      const pf = await DB.get('files', prev.id);
      const merged = await mergeBlobs([pf.blob, f.blob]);
      await DB.put('files', { id: prev.id, blob: merged });
      prev.pageCount += d.pageCount; prev.hasOnam = prev.pageCount >= 4; prev.sourcePages = [...(prev.sourcePages || []), ...(d.sourcePages || [])];
      await DB.put('docs', prev); await DB.del('docs', d.id); await DB.del('files', d.id); await DB.del('imgs', d.id).catch(() => { });
      toast('Önceki hastaya eklendi.'); exportDocs([prev], true); arg?.id ? nav('search') : next();
    };
  };
  show();
};
async function drawThumbs(blob, el, d) {
  initPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  el.innerHTML = '';
  /* düğmeler küçük resimler çizilirken de çalışsın */
  el.onclick = e => { const b = e.target.closest('[data-split]'); if (b) doSplit(b); };
  for (let i = 1; i <= pdf.numPages; i++) {
    const c = await renderPage(pdf, i, 300);
    const w = document.createElement('div'); w.className = 'thumb';
    w.appendChild(c); w.insertAdjacentHTML('beforeend', `<div>Sayfa ${i}</div>${i > 1 ? `<button class="btn s" data-split="${i}">Buradan ayır</button>` : ''}`);
    c.style.cursor = 'zoom-in'; c.onclick = () => openBlob(blob);
    el.appendChild(w);
  }
  await pdf.destroy();
  async function doSplit(b) {
    if (doSplit.busy) return; doSplit.busy = true; try {
    const at = +b.dataset.split;
    if (!confirm(`Sayfa ${at} ve sonrası yeni bir hasta olarak ayrılsın mı?`)) return;
    const src = await PDFLib.PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    const mk = async (idxs) => { const nd = await PDFLib.PDFDocument.create(); (await nd.copyPages(src, idxs)).forEach(p => nd.addPage(p)); return new Blob([await nd.save()], { type: 'application/pdf' }); };
    const all = src.getPageIndices();
    const a = await mk(all.slice(0, at - 1)), bb = await mk(all.slice(at - 1));
    await DB.put('files', { id: d.id, blob: a });
    const sp = d.sourcePages || [];
    const nd = { ...d, id: uid(), name: '', protocol: '', barcode: '', status: 'kontrol', warn: ['Elle ayrıldı'], pageCount: all.length - at + 1, hasOnam: all.length - at + 1 >= 4, sourcePages: sp.slice(at - 1), order: d.order + 0.5, exportedAs: null };
    d.pageCount = at - 1; d.hasOnam = d.pageCount >= 4; d.sourcePages = sp.slice(0, at - 1);
    await DB.put('docs', d); await DB.put('files', { id: nd.id, blob: bb });
    toast('Ayrıldı. Yeni parçanın etiketi okunuyor…', 8000);
    await autoReadDoc(nd, bb);
    await DB.put('docs', nd);
    toast('Ayrıldı. Yeni parça kontrol listesine eklendi.'); nav('review', d.status === 'kontrol' ? undefined : { id: d.id });
    } finally { doSplit.busy = false; }
  }
}

/* ---------- Ara ---------- */
VIEWS.search = async (m, arg) => {
  m.innerHTML = `<h2>Hasta ara</h2><p class="sub">İsim, soyisim, protokol numarası ya da tarih yazın. Türkçe harf ve büyük/küçük harf fark etmez: "ayse cakirtas" yazmanız yeterli.</p>
  <input class="search" id="q" placeholder="ör. ayse cakirtas  ·  4100231  ·  01.12.2026" autocomplete="off">
  <div class="row" style="margin:10px 0"><label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" id="sx" checked> Excel listesi</label>
  <label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" id="sd" checked> Sistemdeki evraklar</label>
  <label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" id="si" checked> Enjeksiyonlar</label>
  <label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" id="sv" checked> Drive klasörü</label>
  <span class="muted" id="sinfo"></span></div>
  <div id="sel" class="note" style="display:none"></div>
  <div id="sr"></div>`;
  const q = $('#q'); q.focus();
  $('#sinfo').textContent = 'Liste hazırlanıyor…';
  await loadExcel(); await driveFiles();
  const sinfo = () => { $('#sinfo') && ($('#sinfo').textContent = `${(XL.files?.length || 0)} Excel dosyasında ${(XL.rows?.length || 0).toLocaleString('tr-TR')} satır, ${(DRIVE.files || []).length.toLocaleString('tr-TR')} Drive dosyası`); };
  sinfo(); SEARCH_REFRESH = async () => { await loadExcel(); sinfo(); if (q.value.trim().length >= 2) run(); };
  const picked = new Map(); /* paket için seçilenler */
  const updSel = () => {
    const s = $('#sel'); if (!picked.size) { s.style.display = 'none'; return; }
    s.style.display = ''; s.innerHTML = `<b>${picked.size}</b> evrak seçildi. <button class="btn p s" id="pk">Tek PDF yap (hasta paketi)</button> <button class="btn s" id="pr">Talebe ekle</button> <button class="btn s" id="pc">Seçimi temizle</button>`;
    $('#pc').onclick = () => { picked.clear(); $$('.pick').forEach(c => c.checked = false); updSel(); };
    $('#pk').onclick = async () => { const blobs = await pickedBlobs(picked); if (!blobs.length) return; download(await mergeBlobs(blobs), `HASTA_PAKETI_${safeName(q.value)}_${fileDate(isoToday())}.pdf`); };
    $('#pr').onclick = () => attachToRequest([...picked.values()]);
  };
  let tmr;
  q.oninput = () => { clearTimeout(tmr); tmr = setTimeout(run, 250); };
  $$('#sx,#sd,#si,#sv').forEach(c => c.onchange = run);
  if (arg?.q) { q.value = arg.q; run(); }
  async function run() {
    const raw = q.value.trim(); const out = $('#sr');
    if (raw.length < 2) { out.innerHTML = ''; return; }
    const ds = findDates(raw); let rest = raw; ds.forEach(() => { rest = rest.replace(/\d{1,4}\s?[.\/\-]\s?\d{1,2}\s?[.\/\-]\s?\d{1,4}/, ' '); });
    const toks = norm(rest).split(' ').filter(Boolean);
    const dateToks = ds.map(d => norm(fmtDate(d)));
    const match = s => { let s2 = null; return toks.every(t => s.includes(t) || (s2 ??= s.replace(/ /g, '')).includes(t)) && dateToks.every(t => s.includes(t)); };
    let html = '';
    if ($('#sd').checked) {
      const docs = (await DB.all('docs')).filter(d => match(norm([d.name, d.protocol, d.barcode, fmtDate(d.date), d.note, locStr(d.loc), d.type === 'enjeksiyon' ? 'enjeksiyon' : ''].join(' '))));
      docs.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      html += `<div class="card"><h3>Sistemdeki evraklar (${docs.length})</h3>${docs.slice(0, 100).map(d => `<div class="res"><div class="h"><div><label><input type="checkbox" class="pick" data-k="d:${d.id}"> <span class="nm">${esc(d.name || 'İSİMSİZ')}</span></label> <span class="kv">· <b>${fmtDate(d.date)}</b> · ${d.type === 'enjeksiyon' ? 'Enjeksiyon onamı' : 'Order'} · ${d.pageCount} sayfa${d.hasOnam ? ' (onamlı)' : ''}${d.protocol ? ' · Protokol <b>' + esc(d.protocol) + '</b>' : ''}${locStr(d.loc) ? ' · 📍 <b>' + esc(locStr(d.loc)) + '</b>' : ''}</span> ${statusTag(d)}</div>
        <div><button class="btn s p" data-open="${d.id}">Aç</button> <button class="btn s" data-edit="${d.id}">Düzelt</button></div></div></div>`).join('') || '<p class="muted">Bulunamadı.</p>'}${docs.length > 100 ? '<p class="muted">İlk 100 sonuç gösteriliyor, aramayı daraltın.</p>' : ''}</div>`;
    }
    if ($('#si').checked) {
      const inj = (await DB.all('inj')).filter(r => match(norm([r.name, r.protocol, fmtDate(r.prescribed), ...r.days.map(x => fmtDate(x.date)), r.note].join(' '))));
      if (inj.length || toks.length) html += `<div class="card"><h3>Enjeksiyon kayıtları (${inj.length})</h3>${inj.slice(0, 50).map(r => injCard(r, ds[0])).join('') || '<p class="muted">Bulunamadı.</p>'}</div>`;
    }
    if ($('#sx').checked && XL.rows?.length) {
      const groups = new Map(); let total = 0;
      for (const r of XL.rows) { if (match(r.n)) { const f = xlFid(r); if (!groups.has(f)) groups.set(f, []); groups.get(f).push(r); if (++total >= 300) break; } }
      if (!groups.size) html += `<div class="card"><h3>Excel listeleri (0)</h3><p class="muted">${XL.files.map(f => '"' + esc(f.name) + '"').join(', ')} içinde bulunamadı.</p></div>`;
      for (const [fid, hits] of groups) {
        const meta = XL.byId.get(fid); const hdr = meta.headers || [];
        const cols = meta.map.map((ro, i) => ro ? i : -1).filter(i => i >= 0);
        html += `<div class="card xlres" data-xf="${esc(meta.name)}"><h3>📗 Excel: ${esc(meta.name)} (${total >= 300 ? hits.length + '+' : hits.length})</h3><p class="muted" style="margin-top:-6px">Bu sonuçlar <b>"${esc(meta.name)}"</b> dosyasının "${esc(meta.sheet)}" sayfasından geliyor (son güncelleme ${fmtDate(meta.date)}${meta.time ? ' ' + meta.time : ''}). Excel dosyanız değiştirilmez.</p>
        <div class="tbl-wrap"><table><thead><tr><th>Satır</th>${cols.map(i => `<th>${esc(hdr[i] || ROLES[meta.map[i]])}</th>`).join('')}<th></th></tr></thead><tbody>${hits.map(r => `<tr><td class="muted">${r.row}</td>${cols.map(i => `<td>${esc(r.c[i])}</td>`).join('')}<td><button class="btn s" data-find="${esc(xlName(r))}">Evrakını bul</button></td></tr>`).join('')}</tbody></table></div></div>`;
      }
    }
    const dfiles = DRIVE.files || [];
    if ($('#sv').checked && dfiles.length) {
      const hits = dfiles.filter(f => match(f.dn ??= norm(f.path + ' ' + (dateFromFilename(f.name) ? fmtDate(dateFromFilename(f.name)) : '')))).slice(0, 100);
      html += `<div class="card"><h3>Drive klasörü (${hits.length})</h3><p class="muted" style="margin-top:-6px">Dosya adlarında arandı. Dosyalar sadece okunur, yerleri ve adları değişmez.</p>${hits.map(f => `<div class="res"><div class="h"><label><input type="checkbox" class="pick" data-k="v:${esc(f.path)}"> ${esc(f.path)}</label><button class="btn s" data-dopen="${esc(f.path)}">Aç</button></div></div>`).join('') || '<p class="muted">Bulunamadı.</p>'}</div>`;
    }
    out.innerHTML = html;
    bindDocTable(out);
    $$('[data-dopen]', out).forEach(b => b.onclick = async () => { try { openBlob(await driveGetFile(b.dataset.dopen)); } catch (e) { toast(e.message); } });
    $$('[data-find]', out).forEach(b => b.onclick = () => { q.value = b.dataset.find; $('#sx').checked = false; run(); });
    $$('.pick', out).forEach(c => { c.checked = picked.has(c.dataset.k); c.onchange = () => { c.checked ? picked.set(c.dataset.k, c.dataset.k) : picked.delete(c.dataset.k); updSel(); }; });
    bindInjCards(out);
  }
};
async function pickedBlobs(picked) {
  const blobs = [];
  for (const k of picked.keys()) {
    try {
      if (k.startsWith('d:')) { const f = await DB.get('files', k.slice(2)); if (f) blobs.push(f.blob); }
      else if (k.startsWith('v:')) { const f = await driveGetFile(k.slice(2)); if (/\.pdf$/i.test(f.name)) blobs.push(f); }
    } catch (e) { toast('Bir dosya okunamadı: ' + e.message); }
  }
  return blobs;
}

/* ---------- Enjeksiyon ---------- */
function injCard(r, hlDate) {
  const n = r.days.length;
  return `<div class="res"><div class="h"><div><span class="nm">${esc(r.name)}</span> <span class="kv">· Doktorun yazdığı tarih <b>${fmtDate(r.prescribed)}</b> · ${n} gün${r.protocol ? ' · Protokol <b>' + esc(r.protocol) + '</b>' : ''}</span></div><div><button class="btn s" data-inj="${r.id}">Aç / düzenle</button></div></div>
  <div class="chips" style="margin-top:6px">${r.days.map((x, i) => `<span class="chip ${x.done ? 'on' : ''}" style="${hlDate && x.date === hlDate ? 'outline:2px solid #1f6feb' : ''}">${i + 1}. gün: <b>${fmtDate(x.date)}</b> ${x.done ? '✔ yapıldı' : '— gelmedi'}${x.docId ? ' 📎' : ''}</span>`).join('')}</div>${r.note ? `<div class="kv" style="margin-top:4px">Not: ${esc(r.note)}</div>` : ''}</div>`;
}
function bindInjCards(root) { $$('[data-inj]', root).forEach(b => b.onclick = () => nav('inj', { id: b.dataset.inj })); }
VIEWS.inj = async (m, arg) => {
  const all = await DB.all('inj');
  let r = arg?.id ? all.find(x => x.id === arg.id) : null;
  const isNew = !r;
  if (!r) r = { id: uid(), name: '', protocol: '', prescribed: isoToday(), days: [], note: '' };
  await loadExcel();
  m.innerHTML = `<h2>Enjeksiyon onamı</h2><p class="sub">Doktorun tek onamla yazdığı bütün iğne günleri tek kayıtta tutulur. Hasta hangi tarihten aranırsa aransın (doktorun yazdığı gün ya da 3. gün) kaydın tamamı çıkar.</p>
  <div class="card"><h3>${isNew ? 'Yeni kayıt' : 'Kaydı düzenle'}</h3>
    <div class="row"><div class="ac" style="flex:1;min-width:260px"><label class="f">Ad Soyad<input id="in" value="${esc(r.name)}" autocomplete="off"></label><div class="ac-list" id="iac" style="display:none"></div></div>
    <label class="f">Protokol<input id="ip" value="${esc(r.protocol)}" style="width:150px"></label>
    <label class="f">Doktorun yazdığı tarih<input id="id" value="${fmtDate(r.prescribed)}" style="width:140px"></label>
    <label class="f">Kaç gün?<input id="ic" type="number" min="1" max="30" value="${r.days.length || 5}" style="width:80px"></label>
    <button class="btn" id="igen" style="margin-top:18px">Günleri oluştur</button></div>
    <p class="muted" style="margin:12px 0 6px">Her gün için hasta geldiyse işaretleyin. Gelmediği gün kaydırıldıysa tarihine tıklayıp değiştirin.</p>
    <div id="idays"></div>
    <label class="f" style="margin-top:10px">Not (ör. "3. gün kalçada şişlik şikayeti")<input id="inote" value="${esc(r.note)}"></label>
    <div class="row" style="margin-top:14px"><button class="btn g" id="isave">✔ Kaydet</button>${!isNew ? '<button class="btn r" id="idel">Sil</button>' : ''}<button class="btn" id="inew">Yeni kayıt</button></div>
  </div>
  <div class="card"><h3>Tarihe göre bak</h3><div class="row"><input id="iq" placeholder="ör. 03.12.2026" style="width:180px"><button class="btn" id="iqb">O gün iğnesi olanlar</button></div><div id="iqr" style="margin-top:10px"></div></div>
  <div class="card"><h3>Son kayıtlar</h3><div id="ilist">${all.sort((a, b) => b.prescribed.localeCompare(a.prescribed)).slice(0, 30).map(x => injCard(x)).join('') || '<p class="muted">Henüz kayıt yok.</p>'}</div></div>`;
  const drawDays = () => {
    $('#idays').innerHTML = r.days.map((x, i) => `<div class="row" style="margin-bottom:6px"><b style="width:60px">${i + 1}. gün</b><input class="dd" data-i="${i}" value="${fmtDate(x.date)}" style="width:140px">
      <label class="f" style="flex-direction:row;gap:6px;align-items:center"><input type="checkbox" class="dk" data-i="${i}" ${x.done ? 'checked' : ''}> yapıldı</label>
      ${x.docId ? `<button class="btn s" data-do="${x.docId}">Onamı aç 📎</button>` : ''}<label class="btn s">Onam PDF ekle<input type="file" accept="application/pdf" class="df" data-i="${i}" style="display:none"></label>
      <button class="btn s r" data-rm="${i}">Sil</button></div>`).join('') + `<button class="btn s" id="iadd">+ Gün ekle</button>`;
    $$('.dd').forEach(e => e.onchange = () => { const v = parseUserDate(e.value); if (v) r.days[+e.dataset.i].date = v; else toast('Tarihi 01.12.2026 şeklinde yazın'); });
    $$('.dk').forEach(e => e.onchange = () => r.days[+e.dataset.i].done = e.checked);
    $$('[data-rm]').forEach(e => e.onclick = () => { r.days.splice(+e.dataset.rm, 1); drawDays(); });
    $$('[data-do]').forEach(e => e.onclick = async () => { const f = await DB.get('files', e.dataset.do); if (f) openBlob(f.blob); });
    $$('.df').forEach(e => e.onchange = async () => {
      const f = e.files[0]; if (!f) return; const x = r.days[+e.dataset.i];
      const doc = { id: uid(), type: 'enjeksiyon', name: trUpper($('#in').value), protocol: digits($('#ip').value), barcode: '', date: x.date, pageCount: 1, hasOnam: true, status: 'ok', warn: [], how: 'enjeksiyon ekranından', source: f.name, sourcePages: [], batch: 'inj', order: 0, loc: { klasor: '', kutu: '', raf: '' }, note: `Enjeksiyon ${+e.dataset.i + 1}. gün`, createdAt: new Date().toISOString() };
      try { initPdfJs(); const p = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; doc.pageCount = p.numPages; await p.destroy(); } catch (er) { }
      await DB.put('files', { id: doc.id, blob: f }); await DB.put('docs', doc); x.docId = doc.id; x.done = true; drawDays(); toast('Onam eklendi.');
    });
    $('#iadd').onclick = () => { const last = r.days[r.days.length - 1]?.date || r.prescribed; r.days.push({ date: r.days.length ? addDays(last, 1) : r.prescribed, done: false }); drawDays(); };
  };
  drawDays();
  $('#igen').onclick = () => {
    const d0 = parseUserDate($('#id').value); if (!d0) { toast('Doktorun yazdığı tarihi 01.12.2026 şeklinde yazın'); return; }
    r.prescribed = d0; const n = Math.max(1, Math.min(30, +$('#ic').value || 1));
    r.days = Array.from({ length: n }, (_, i) => r.days[i] && i > 0 ? r.days[i] : { date: addDays(d0, i), done: r.days[i]?.done || false, docId: r.days[i]?.docId });
    r.days.forEach((x, i) => { if (!r.days[i].date) x.date = addDays(d0, i); });
    drawDays();
  };
  const ni = $('#in'), iac = $('#iac');
  ni.oninput = () => {
    const q = norm(ni.value); if (q.length < 3 || !XL.rows?.length) { iac.style.display = 'none'; return; }
    const toks = q.split(' '), hits = [];
    for (const x of XL.rows) { if (toks.every(t => x.n.includes(t))) { hits.push(x); if (hits.length >= 12) break; } }
    iac.innerHTML = hits.map((x, i) => `<div data-i="${i}">${esc(xlName(x))} <span class="muted">${esc(xlField(x, 'protokol'))} ${esc(xlField(x, 'tarih'))}</span></div>`).join('');
    iac.style.display = hits.length ? '' : 'none';
    $$('div', iac).forEach(el => el.onclick = () => { const x = hits[+el.dataset.i]; ni.value = trUpper(xlName(x)); $('#ip').value = digits(xlField(x, 'protokol')); iac.style.display = 'none'; });
  };
  $('#isave').onclick = async () => {
    r.name = trUpper(ni.value.trim()); r.protocol = digits($('#ip').value); r.note = $('#inote').value;
    const d0 = parseUserDate($('#id').value); if (d0) r.prescribed = d0;
    if (!r.name) { toast('Ad soyad yazın'); return; }
    if (!r.days.length) r.days = [{ date: r.prescribed, done: true }];
    await DB.put('inj', r); toast('Kaydedildi.'); nav('inj', { id: r.id });
  };
  if ($('#idel')) $('#idel').onclick = async () => { if (confirm('Bu enjeksiyon kaydı silinsin mi?')) { await DB.del('inj', r.id); nav('inj'); } };
  $('#inew').onclick = () => nav('inj');
  $('#iqb').onclick = () => {
    const d = parseUserDate($('#iq').value); if (!d) { toast('Tarihi 01.12.2026 şeklinde yazın'); return; }
    const hits = all.filter(x => x.prescribed === d || x.days.some(y => y.date === d));
    $('#iqr').innerHTML = hits.map(x => injCard(x, d)).join('') || '<p class="muted">Bu tarihte kayıt yok.</p>'; bindInjCards($('#iqr'));
  };
  bindInjCards(m);
};

/* ---------- Talepler ---------- */
const REQ_ST = ['Bekliyor', 'Hazırlanıyor', 'Gönderildi'];
async function attachToRequest(keys) {
  const reqs = (await DB.all('reqs')).filter(r => r.status !== 'Gönderildi');
  const box = modal(`<h3>Talebe ekle</h3><p class="muted">Seçilen ${keys.length} evrak hangi talebe eklensin?</p>
    <select id="rs" style="width:100%">${reqs.map(r => `<option value="${r.id}">${fmtDate(r.date)} · ${esc(r.from)} · ${esc(r.patient)}</option>`).join('')}<option value="__new">+ Yeni talep oluştur</option></select>
    <div class="row" style="margin-top:12px"><button class="btn p" id="rok">Ekle</button><button class="btn" id="rx">Vazgeç</button></div>`);
  $('#rx', box).onclick = closeModal;
  $('#rok', box).onclick = async () => {
    const v = $('#rs', box).value; closeModal();
    let r = v === '__new' ? { id: uid(), date: isoToday(), from: '', patient: '', what: '', due: '', status: 'Bekliyor', note: '', items: [], log: [] } : await DB.get('reqs', v);
    r.items = [...new Set([...(r.items || []), ...keys])]; await DB.put('reqs', r); toast('Talebe eklendi.'); nav('reqs', { id: r.id });
  };
}
VIEWS.reqs = async (m, arg) => {
  const all = (await DB.all('reqs')).sort((a, b) => b.date.localeCompare(a.date));
  const today = isoToday();
  let r = arg?.id ? all.find(x => x.id === arg.id) : null;
  const form = r || arg?.new;
  if (!r && arg?.new) r = { id: uid(), date: today, from: '', patient: '', what: '', due: '', status: 'Bekliyor', note: '', items: [], log: [] };
  m.innerHTML = `<h2>Evrak talepleri</h2><p class="sub">Gelen her evrak talebini buraya yazın: kim istedi, hangi hasta, ne zamana kadar, gönderildi mi. Hasta bilgisinin kime verildiğinin kaydı (KVKK açısından) böylece tutulmuş olur.</p>
  ${form ? `<div class="card"><h3>${arg?.new ? 'Yeni talep' : 'Talep'}</h3>
    <div class="row"><label class="f">Geliş tarihi<input id="qd" value="${fmtDate(r.date)}" style="width:140px"></label>
    <label class="f" style="flex:1">Talep eden (kurum / kişi)<input id="qf" value="${esc(r.from)}" placeholder="ör. Hukuk birimi, SGK, hasta yakını"></label>
    <label class="f" style="flex:1">Hasta<input id="qp" value="${esc(r.patient)}"></label></div>
    <div class="row" style="margin-top:10px"><label class="f" style="flex:2">İstenen evrak<input id="qw" value="${esc(r.what)}" placeholder="ör. 06.2025 order ve onam"></label>
    <label class="f">Son tarih<input id="qu" value="${fmtDate(r.due)}" style="width:140px"></label>
    <label class="f">Durum<select id="qs">${REQ_ST.map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
    <label class="f" style="margin-top:10px">Not<input id="qn" value="${esc(r.note)}"></label>
    <h3 style="margin-top:16px">Bu talebe eklenen evraklar (${r.items.length})</h3>
    <div id="qi"></div>
    <div class="row" style="margin-top:12px"><button class="btn g" id="qsave">✔ Kaydet</button><button class="btn" id="qfind">Evrak ara ve ekle</button>${r.items.length ? '<button class="btn p" id="qpk">Tek PDF yap (gönderime hazır)</button>' : ''}${!arg?.new ? '<button class="btn r" id="qdel">Sil</button>' : ''}<button class="btn" id="qback">Listeye dön</button></div>
    ${r.log?.length ? `<p class="muted" style="margin-top:10px">${r.log.map(esc).join('<br>')}</p>` : ''}</div>` : `<button class="btn p" id="qnew">+ Yeni talep</button>`}
  <div class="card" style="margin-top:14px"><h3>Tüm talepler</h3>
  ${all.length ? `<table><thead><tr><th>Geliş</th><th>Talep eden</th><th>Hasta</th><th>İstenen</th><th>Son tarih</th><th>Durum</th><th></th></tr></thead><tbody>${all.map(x => `<tr><td>${fmtDate(x.date)}</td><td>${esc(x.from)}</td><td>${esc(x.patient)}</td><td>${esc(x.what)}</td><td>${fmtDate(x.due)}${x.status !== 'Gönderildi' && x.due && x.due < today ? ' <span class="tag t-b">gecikti</span>' : ''}</td><td><span class="tag ${x.status === 'Gönderildi' ? 't-ok' : x.status === 'Hazırlanıyor' ? 't-i' : 't-w'}">${x.status}</span>${x.sentAt ? `<div class="muted" style="font-size:12px">${fmtDate(x.sentAt)}</div>` : ''}</td><td><button class="btn s" data-q="${x.id}">Aç</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Henüz talep yok.</p>'}</div>`;
  $$('[data-q]', m).forEach(b => b.onclick = () => nav('reqs', { id: b.dataset.q }));
  if ($('#qnew')) $('#qnew').onclick = () => nav('reqs', { new: true });
  if (!form) return;
  const items = []; for (const k of r.items) { if (k.startsWith('d:')) { const d = await DB.get('docs', k.slice(2)); items.push({ k, label: d ? `${d.name} · ${fmtDate(d.date)} · ${d.pageCount} sayfa` : '(silinmiş evrak)' }); } else items.push({ k, label: 'Drive: ' + k.slice(2) }); }
  $('#qi').innerHTML = items.map(i => `<div class="chip" style="margin:3px">${esc(i.label)} <button data-rmk="${esc(i.k)}">×</button></div>`).join('') || '<p class="muted">Henüz evrak eklenmedi. "Evrak ara ve ekle" ile arayıp seçin.</p>';
  $$('[data-rmk]', m).forEach(b => b.onclick = async () => { r.items = r.items.filter(k => k !== b.dataset.rmk); await DB.put('reqs', r); nav('reqs', { id: r.id }); });
  const collect = () => { r.date = parseUserDate($('#qd').value) || r.date; r.from = $('#qf').value; r.patient = $('#qp').value; r.what = $('#qw').value; r.due = parseUserDate($('#qu').value) || ''; r.note = $('#qn').value; const st = $('#qs').value; if (st !== r.status) { r.log = [...(r.log || []), `${fmtDate(today)}: durum "${st}" yapıldı`]; if (st === 'Gönderildi') r.sentAt = today; } r.status = st; };
  $('#qsave').onclick = async () => { collect(); await DB.put('reqs', r); toast('Kaydedildi.'); refreshBadges(); nav('reqs', { id: r.id }); };
  $('#qfind').onclick = async () => { collect(); await DB.put('reqs', r); nav('search', { q: r.patient }); toast('Evrakları seçip "Talebe ekle" düğmesine basın.', 5000); };
  if ($('#qpk')) $('#qpk').onclick = async () => { const p = new Map(r.items.map(k => [k, k])); const bl = await pickedBlobs(p); if (!bl.length) return; download(await mergeBlobs(bl), `TALEP_${safeName(r.patient)}_${fileDate(isoToday())}.pdf`); };
  if ($('#qdel')) $('#qdel').onclick = async () => { if (confirm('Talep silinsin mi?')) { await DB.del('reqs', r.id); nav('reqs'); } };
  $('#qback').onclick = () => nav('reqs');
};

/* ---------- Günler ve yerler ---------- */
VIEWS.days = async (m, arg) => {
  const docs = await DB.all('docs');
  if (arg?.day !== undefined) {
    const day = arg.day; const list = docs.filter(d => (d.date || '') === day).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'tr'));
    m.innerHTML = `<h2>${day ? fmtDate(day) : 'Tarihsiz'} <span class="muted" style="font-size:18px">(${list.length} evrak)</span></h2>
    <div class="card"><h3>Bu günün evrakı nerede duruyor?</h3><p class="muted">Seçili evrakların (hiçbiri seçili değilse hepsinin) yerini tek seferde yazın.</p>
    <div class="row"><label class="f">Klasör<input id="lk" style="width:130px"></label><label class="f">Kutu<input id="lu" style="width:100px"></label><label class="f">Raf<input id="lr" style="width:100px"></label><button class="btn g" id="lset" style="margin-top:18px">Yeri kaydet</button></div></div>
    <div class="row noprint" style="margin-bottom:10px"><button class="btn" id="dzip">Bu günün PDF'lerini indir (.zip)</button><button class="btn" id="dexp">Sistem klasörüne kaydet</button><button class="btn" id="dlabel">Kutu etiketi yazdır</button><button class="btn" id="dback">Günlere dön</button></div>
    <div class="card">${docTable(list, true)}</div>`;
    bindDocTable(m);
    const sel = () => { const ids = $$('.dsel:checked').map(c => c.value); return ids.length ? list.filter(d => ids.includes(d.id)) : list; };
    $('#lset').onclick = async () => { const L = { klasor: $('#lk').value.trim(), kutu: $('#lu').value.trim(), raf: $('#lr').value.trim() }; const s = sel(); for (const d of s) { d.loc = { ...d.loc, ...Object.fromEntries(Object.entries(L).filter(([, v]) => v)) }; await DB.put('docs', d); } toast(`${s.length} evrakın yeri kaydedildi.`); nav('days', { day }); };
    $('#dzip').onclick = async () => { const z = new JSZip(); for (const d of sel()) { const f = await DB.get('files', d.id); if (f) z.file(docFileName(d), f.blob); } download(await z.generateAsync({ type: 'blob' }), `${fileDate(day)}.zip`); };
    $('#dexp').onclick = async () => { const n = await exportDocs(sel(), false); if (n) toast(`${n} dosya kaydedildi.`); };
    $('#dlabel').onclick = () => printLabel(day, sel());
    $('#dback').onclick = () => nav('days');
    return;
  }
  const by = {}; for (const d of docs) { const k = d.date || ''; (by[k] = by[k] || { n: 0, k: 0, onam: 0, locs: new Set() }); by[k].n++; if (d.status === 'kontrol') by[k].k++; if (d.hasOnam) by[k].onam++; const l = locStr(d.loc); if (l) by[k].locs.add(l); }
  const keys = Object.keys(by).sort().reverse();
  m.innerHTML = `<h2>Günler ve yerler</h2><p class="sub">Taramada karışık gelen tarihler burada kendi günlerine ayrılmış olarak görünür. Bir güne tıklayıp evrakın hangi klasör ya da kutuda durduğunu yazabilirsiniz.</p>
  <div class="card">${keys.length ? `<table><thead><tr><th>Gün</th><th>Evrak</th><th>Onamlı</th><th>Kontrol bekleyen</th><th>Yeri</th><th></th></tr></thead><tbody>${keys.map(k => `<tr><td><b>${k ? fmtDate(k) : 'Tarihsiz'}</b></td><td>${by[k].n}</td><td>${by[k].onam}</td><td>${by[k].k ? `<span class="tag t-w">${by[k].k}</span>` : '—'}</td><td>${esc([...by[k].locs].slice(0, 3).join(' / '))}</td><td><button class="btn s" data-day="${k}">Aç</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Henüz işlenmiş evrak yok.</p>'}</div>
  <div class="card"><h3>Aylık özet</h3>${monthSummary(docs)}</div>`;
  $$('[data-day]', m).forEach(b => b.onclick = () => nav('days', { day: b.dataset.day }));
};
function monthSummary(docs) {
  const by = {}; for (const d of docs) { const k = (d.date || '').slice(0, 7) || 'Tarihsiz'; by[k] = by[k] || { n: 0, onam: 0, inj: 0 }; by[k].n++; if (d.hasOnam) by[k].onam++; if (d.type === 'enjeksiyon') by[k].inj++; }
  const ks = Object.keys(by).sort().reverse(); if (!ks.length) return '<p class="muted">Veri yok.</p>';
  return `<table><thead><tr><th>Ay</th><th>Toplam evrak</th><th>Onamlı order</th><th>Enjeksiyon onamı</th></tr></thead><tbody>${ks.map(k => `<tr><td>${k}</td><td>${by[k].n}</td><td>${by[k].onam}</td><td>${by[k].inj}</td></tr>`).join('')}</tbody></table>`;
}
function printLabel(day, list) {
  const locs = [...new Set(list.map(d => locStr(d.loc)).filter(Boolean))].join(' / ');
  const names = list.map(d => d.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr'));
  const w = window.open('', '_blank');
  w.document.write(`<html><head><meta charset="utf-8"><title>Etiket</title><style>body{font-family:Arial;margin:30px}.lb{border:3px solid #000;padding:24px;width:600px}h1{font-size:40px;margin:0}h2{font-size:24px;margin:8px 0}p{font-size:16px}</style></head><body><div class="lb"><h1>${day ? fmtDate(day) : 'TARİHSİZ'}</h1><h2>${esc(locs || '')}</h2><p><b>${list.length}</b> hasta evrakı · ${list.filter(d => d.hasOnam).length} onamlı</p><p>${esc(names[0] || '')} — ${esc(names[names.length - 1] || '')}</p></div><script>window.print()<\/script></body></html>`);
  w.document.close();
}

/* ---------- Ayarlar ve yedek ---------- */
VIEWS.settings = async (m) => {
  const xfs = await xlFiles();
  const dh = await DB.kget('driveHandle'); const dfi = await driveFiles();
  const oh = await DB.kget('outHandle');
  const lastBk = await DB.kget('lastBackup');
  const fsOK = 'showDirectoryPicker' in window;
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  m.innerHTML = `<h2>Ayarlar ve yedek</h2>
  <div class="card"><h3>1. Excel listeleri (sadece okunur)</h3>
    <p class="muted">Tuttuğunuz Excel dosyalarını buraya ekleyin, <b>birden fazla dosya</b> ekleyebilirsiniz. Program dosyaları <b>sadece okur</b>, içlerinde hiçbir şeyi değiştirmez. Excel'de değişiklik yapıp kaydettiğinizde program bunu <b>kendisi fark eder</b> ve yenilikleri alır, dosyayı tekrar yüklemeniz gerekmez. Excel dosyası bilgisayarda (ya da bilgisayardaki Google Drive klasöründe) durmalıdır.</p>
    ${xfs.map(f => `<div class="note xlitem"><div class="row" style="justify-content:space-between"><div>📗 <b>${esc(f.name)}</b> · ${esc(f.sheet || '')} sayfası · ${(f.count || 0).toLocaleString('tr-TR')} satır · son güncelleme ${fmtDate(f.date)}${f.time ? ' ' + f.time : ''}<br>
      ${f.auto ? (f.missing ? '<span style="color:#cf222e">⚠️ Dosya yerinde bulunamadı (taşındı ya da adı değişti). Yeni yerinden tekrar ekleyin.</span>' : '<span style="color:#1a7f37">🔄 Otomatik takipte: değişiklikler kendiliğinden gelir.</span>') : '<span class="muted">Otomatik takip yok. Takip için bu dosyayı "Excel dosyası ekle" ile bir kez yeniden seçin.</span>'}
      ${f.warn ? `<br><span style="color:#9a6700">⚠️ ${esc(f.warn)}</span>` : ''}</div>
      <div class="row"><button class="btn s" data-xremap="${f.id}">Sütunları düzelt</button><button class="btn s" data-xdel="${f.id}">Listeden çıkar</button></div></div></div>`).join('')}
    <div class="row"><button class="btn p" id="xadd">➕ Excel dosyası ekle</button>${xfs.some(f => f.auto) ? '<button class="btn" id="xnow">🔄 Şimdi kontrol et</button>' : ''}<span id="xnowst" class="muted"></span></div>
    <input type="file" id="xf" accept=".xlsx,.xls,.xlsm,.csv" style="display:none"><div id="xmap"></div></div>
  <div class="card"><h3>2. Drive klasörü (sadece okunur)</h3>
    <p class="muted">Bilgisayarınızda Google Drive klasörü varsa (ör. "G:\\Drive'ım\\Arşiv") burada seçin. Program bu klasörü <b>sadece okuma izniyle</b> açar: dosya ekleyemez, silemez, adını değiştiremez. Klasördeki dosyaları aramada gösterir ve eski PDF'leri işlemek için okur.</p>
    ${!fsOK ? '<div class="badbox">Bu tarayıcı klasör seçmeyi desteklemiyor. Lütfen Google Chrome ya da Microsoft Edge kullanın.</div>' : ''}
    ${dh ? `<div class="note">Seçili: <b>${esc(dh.name)}</b> · ${dfi.length.toLocaleString('tr-TR')} dosya listelendi${(await DB.kget('driveIndexTime')) ? ' · son kontrol ' + esc(await DB.kget('driveIndexTime')) : ''}<br><span style="color:#1a7f37">🔄 Klasöre eklenen yeni dosyalar program açıkken kendiliğinden listeye girer.</span></div>` : ''}
    <div class="row"><button class="btn" id="dsel" ${fsOK ? '' : 'disabled'}>${dh ? 'Başka klasör seç' : 'Drive klasörünü seç'}</button>${dh ? '<button class="btn" id="dref">Listeyi yenile</button>' : ''}<span id="dst" class="muted"></span></div></div>
  <div class="card"><h3>3. Programın kendi klasörü (isimlendirilmiş PDF'ler buraya kaydedilir)</h3>
    <p class="muted">Hasta hasta ayrılmış PDF'ler program içinde saklanır. İsterseniz bilgisayarda <b>yeni, boş bir klasör</b> seçin (ör. "Belgeler\\Arşiv Asistanı"), program PDF'leri oraya ay ve gün klasörleri halinde kaydeder. Drive klasörünüzü veya Excel'in bulunduğu klasörü <b>seçmeyin</b>, program buna zaten izin vermez.</p>
    ${oh ? `<div class="note">Seçili: <b>${esc(oh.name)}</b></div>` : ''}
    <div class="row"><button class="btn" id="osel" ${fsOK ? '' : 'disabled'}>${oh ? 'Başka klasör seç' : 'Klasör seç'}</button>${oh ? '<button class="btn" id="oall">Tüm evrakı klasöre kaydet</button>' : ''}</div></div>
  <div class="card"><h3>4. Yedek</h3>
    <p class="muted">Kayıtlarınız bu bilgisayarda, tarayıcının içinde durur. Tarayıcı verisi silinirse kaybolmaması için haftada bir yedek alın ve yedeği USB belleğe ya da güvenli bir yere koyun. Son yedek: <b>${lastBk ? fmtDate(lastBk) : 'hiç alınmadı'}</b>${oh ? '. Program klasörü seçili olduğu için kayıtların kopyası her gün o klasörün "yedekler" bölümüne de otomatik yazılır.' : ''}</p>
    <div class="row"><button class="btn p" id="bk">Yedek al (PDF'ler dahil)</button><button class="btn" id="bk2">Yedek al (sadece kayıtlar, küçük)</button><label class="btn">Yedekten geri yükle<input type="file" id="rs" accept=".zip,.json" style="display:none"></label></div>
    ${est ? `<p class="muted" style="font-size:13px">Kullanılan alan: ${(est.usage / 1048576).toFixed(0)} MB / ${(est.quota / 1073741824).toFixed(0)} GB</p>` : ''}</div>
  <div class="card"><h3>5. Kişisel ayarlar</h3>
    <div class="row"><label class="f">Ana sayfada görünecek isim<input id="sname" value="${esc(await DB.kget('userName', ''))}" style="width:280px"></label><button class="btn" id="snameok" style="margin-top:18px">Kaydet</button></div>
    <p class="muted" style="margin-top:12px">Sesle giriş: <b>${{ available: 'hazır (bilgisayarın içinde çalışıyor)', downloadable: 'Türkçe ses paketi ilk kullanımda indirilecek', downloading: 'Türkçe ses paketi iniyor', unavailable: 'bu bilgisayarda cihaz içi Türkçe tanıma yok', yok: 'bu tarayıcıda yok, Chrome\'u güncelleyin', bulut: 'Google üzerinden çalışıyor' }[await voiceStatus()] || '?'}</b>. Söyledikleriniz bilgisayardan dışarı gönderilmez.</p></div>
  <div class="card" id="trbox"></div>
  <div class="card"><h3>Program hakkında</h3><p class="muted">Arşiv Asistanı sürüm ${VERSION} (${VERSION_DATE}). Hasta bilgileri internete gönderilmez; tüm okuma işlemleri bu bilgisayarda yapılır. Yeni sürüm geldiğinde dosyayı yenisiyle değiştirmeniz yeterli, kayıtlarınız silinmez.</p></div>`;
  $('#xf').onchange = e => e.target.files[0] && excelImport(e.target.files[0], $('#xmap'), null);
  $('#xadd').onclick = async () => {
    if (!window.showOpenFilePicker) { $('#xf').click(); return; }
    try {
      const [h] = await window.showOpenFilePicker({ id: 'excel', multiple: false, types: [{ description: 'Excel', accept: { 'application/vnd.ms-excel': ['.xls', '.xlsx', '.xlsm', '.csv'] } }] });
      excelImport(await h.getFile(), $('#xmap'), h);
    } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
  };
  if ($('#xnow')) $('#xnow').onclick = async () => { $('#xnowst').textContent = 'Kontrol ediliyor…'; await askAutoPermission(); const r = await autoRefresh(false, true); $('#xnowst').textContent = r ? (r.xl ? `${r.xl} dosyada yenilik vardı, alındı.` : 'Excel dosyalarında yenilik yok.') : ''; if (r?.xl) nav('settings'); };
  $$('[data-xdel]', m).forEach(b => b.onclick = async () => {
    const f = xfs.find(x => x.id === b.dataset.xdel);
    if (!confirm(`"${f.name}" programın listesinden çıkarılsın mı? Excel dosyanız silinmez ve değişmez, sadece program artık onu okumaz.`)) return;
    await xlRemove(f.id); toast('Listeden çıkarıldı. Excel dosyanız olduğu gibi duruyor.'); nav('settings');
  });
  $$('[data-xremap]', m).forEach(b => b.onclick = async () => {
    const f = xfs.find(x => x.id === b.dataset.xremap); const h = await DB.kget('xlh_' + f.id);
    if (!h) { toast('Bu dosya için "Excel dosyası ekle" ile dosyayı yeniden seçin.', 5000); return; }
    if ((await h.queryPermission({ mode: 'read' })) !== 'granted' && (await h.requestPermission({ mode: 'read' })) !== 'granted') { toast('İzin verilmedi.'); return; }
    try { excelImport(await h.getFile(), $('#xmap'), h, f); $('#xmap').scrollIntoView({ behavior: 'smooth' }); } catch (e) { toast('Dosya açılamadı: ' + e.message, 5000); }
  });
  if ($('#dsel')) $('#dsel').onclick = async () => {
    try {
      const h = await window.showDirectoryPicker({ id: 'drive', mode: 'read' });
      await DB.kset('driveHandle', h); DRIVE.handle = h; await indexDrive(h, $('#dst')); nav('settings');
    } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
  };
  if ($('#dref')) $('#dref').onclick = async () => { const h = await driveHandle(true); if (!h) { toast('İzin verilmedi.'); return; } await indexDrive(h, $('#dst')); nav('settings'); };
  if ($('#osel')) $('#osel').onclick = async () => {
    try {
      const h = await window.showDirectoryPicker({ id: 'out', mode: 'readwrite' });
      const d = await DB.kget('driveHandle');
      if (d && ((await d.isSameEntry(h)) || (await d.resolve(h)) !== null)) { toast('Bu klasör Drive klasörünüzün içinde. Lütfen başka, boş bir klasör seçin.', 6000); return; }
      await DB.kset('outHandle', h); toast('Klasör seçildi.'); nav('settings');
    } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
  };
  if ($('#oall')) $('#oall').onclick = async () => { toast('Kaydediliyor…'); const n = await exportDocs(await DB.all('docs'), false); toast(`${n} dosya kaydedildi.`); };
  syncUI($('#trbox'));
  $('#snameok').onclick = async () => { await DB.kset('userName', $('#sname').value.trim()); toast('Kaydedildi.'); };
  $('#bk').onclick = () => backup(true);
  $('#bk2').onclick = () => backup(false);
  $('#rs').onchange = e => e.target.files[0] && restore(e.target.files[0]);
};
async function indexDrive(h, st, quiet = false) {
  const out = []; if (st) st.textContent = 'Dosyalar listeleniyor…';
  await walkDir(h, '', out, n => st && (st.textContent = `${n} dosya bulundu…`));
  const before = (DRIVE.files || []).length;
  DRIVE.files = out; await DB.kset('driveIndex', out); await DB.kset('driveIndexDate', isoToday()); await DB.kset('driveIndexTime', fmtDate(isoToday()) + ' ' + hhmm());
  if (!quiet) toast(`${out.length} dosya listelendi.`);
  return out.length - before;
}
function hhmm(d = new Date()) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function xlRead(buf) {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true, dense: true });
  return wb.SheetNames.map(n => ({ n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }) }));
}
function xlHeaderIdx(rows) {
  for (let i = 0; i < Math.min(10, rows.length); i++) { const t = rows[i].map(v => norm(v)).join(' '); if (/\b(AD|ADI|SOYAD|SOYADI|PROTOKOL|TARIH|BOLUM)\b/.test(t)) return i; }
  return -1;
}
const xlRange = fid => fid === 'eski' ? IDBKeyRange.bound(-Infinity, Infinity) : IDBKeyRange.bound(fid + ':', fid + ':￿');
async function xlDeleteKeys(keys) {
  for (let i = 0; i < keys.length; i += 5000) await new Promise((res, rej) => { const t = DB.db.transaction('excel', 'readwrite'); const st = t.objectStore('excel'); for (const k of keys.slice(i, i + 5000)) st.delete(k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
/* Excel satırlarını programın kendi kopyasına yazar. Önce yenileri yazılır, sonra artık olmayanlar silinir: arama hiç boş kalmaz. */
async function xlStore(meta, rows, onp) {
  const { id, map } = meta; const ncol = map.length; const start = (meta.hdrIdx ?? -1) + 1;
  const keep = new Set(); const batch = []; let n = 0;
  for (let i = start; i < rows.length; i++) {
    const r = rows[i]; if (!r || !r.some(v => v !== '')) continue;
    const c = Array.from({ length: ncol }, (_, j) => map[j] ? excelCellToStr(r[j]) : '');
    const extra = c.map((v, j) => map[j] === 'tarih' ? findDates(v).map(d => fmtDate(d)).join(' ') : '').join(' ');
    const key = id + ':' + i; keep.add(key);
    batch.push({ id: key, f: id, row: i + 1, c, n: norm(c.join(' ') + ' ' + extra) }); n++;
    if (batch.length >= 5000) { await DB.putMany('excel', batch.splice(0)); onp && onp(n); await sleep(0); }
  }
  if (batch.length) await DB.putMany('excel', batch);
  const old = await DB.p(DB.tx('excel').getAllKeys(xlRange(id)));
  await xlDeleteKeys(old.filter(k => !keep.has(k)));
  meta.count = n; meta.date = isoToday(); meta.time = hhmm();
  return n;
}
async function xlRemove(fid) {
  await xlDeleteKeys(await DB.p(DB.tx('excel').getAllKeys(xlRange(fid))));
  await DB.del('kv', 'xlh_' + fid);
  await DB.kset('excelFiles', (await xlFiles()).filter(f => f.id !== fid));
  xlReset();
}
/* Dosya ekleme / sütun düzeltme ekranı. handle varsa dosya otomatik takibe alınır. */
async function excelImport(file, box, handle, existing = null) {
  box.innerHTML = '<p class="muted">Excel okunuyor, büyük dosyalarda bir dakika sürebilir…</p>'; await sleep(50);
  let sheets;
  try { sheets = xlRead(await file.arrayBuffer()); } catch (e) { box.innerHTML = `<div class="badbox">Excel okunamadı: ${esc(e.message)}</div>`; return; }
  sheets.sort((a, b) => b.rows.length - a.rows.length);
  let sh = (existing && sheets.find(s => s.n === existing.sheet)) || sheets[0];
  const draw = () => {
    const rows = sh.rows; const ncol = Math.min(30, Math.max(...rows.slice(0, 300).map(r => r.length), 0));
    const hdrIdx = xlHeaderIdx(rows);
    const sample = rows.slice(hdrIdx + 1, hdrIdx + 400).filter(r => r.some(v => v !== ''));
    let guess = []; for (let c = 0; c < ncol; c++) guess.push(guessRole(sample.map(r => r[c]), hdrIdx >= 0 ? rows[hdrIdx][c] : ''));
    /* İki ad sütunu varsa ilki ad, ikincisi soyad */
    const nameCols = guess.map((g, i) => g === 'isim' ? i : -1).filter(i => i >= 0);
    guess.forEach((g, i) => { if (g === 'isim') guess[i] = nameCols.length === 1 ? 'adsoyad' : (i === nameCols[0] ? 'ad' : i === nameCols[1] ? 'soyad' : ''); });
    if (existing && existing.sheet === sh.n) guess = Array.from({ length: ncol }, (_, i) => existing.map[i] || '');
    const L = i => XLSX.utils.encode_col(i);
    box.innerHTML = `<div class="note"><b>${esc(file.name)}</b>: program sütunları tahmin etti. Yanlış olan varsa alttaki kutulardan düzeltin, sonra <b>Listeyi yükle</b>'ye basın.</div>
    ${sheets.length > 1 ? `<label class="f">Sayfa<select id="xs">${sheets.map(s => `<option ${s === sh ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label>` : ''}
    <div class="tbl-wrap" style="margin-top:8px"><table><thead><tr>${Array.from({ length: ncol }, (_, i) => `<th>${L(i)}<br><select data-c="${i}">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${guess[i] === k ? 'selected' : ''}>${v}</option>`).join('')}</select></th>`).join('')}</tr></thead>
    <tbody>${rows.slice(Math.max(0, hdrIdx), Math.max(0, hdrIdx) + 8).map(r => `<tr>${Array.from({ length: ncol }, (_, i) => `<td>${esc(excelCellToStr(r[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:10px"><button class="btn p" id="xgo">Listeyi yükle (${(rows.length - hdrIdx - 1).toLocaleString('tr-TR')} satır)</button><button class="btn" id="xcancel">Vazgeç</button><span id="xst" class="muted"></span></div>`;
    if ($('#xs')) $('#xs').onchange = e => { sh = sheets.find(s => s.n === e.target.value); draw(); };
    $('#xcancel').onclick = () => { box.innerHTML = ''; };
    $('#xgo').onclick = async () => {
      const map = Array.from({ length: ncol }, (_, i) => $(`select[data-c="${i}"]`).value);
      if (!map.some(x => ['ad', 'soyad', 'adsoyad'].includes(x))) { toast('En az bir isim sütunu seçin.'); return; }
      $('#xgo').disabled = true;
      const headers = Array.from({ length: ncol }, (_, i) => hdrIdx >= 0 ? excelCellToStr(rows[hdrIdx][i]) : '');
      const list = await xlFiles();
      /* aynı isimli dosya (ya da düzeltilen dosya) yeniden seçildiyse onun yerine geçer */
      const prev = existing || list.find(f => f.name === file.name);
      const meta = { id: existing ? existing.id : 'x' + Date.now().toString(36), name: file.name, sheet: sh.n, map, headers, hdrIdx, auto: !!handle, lastModified: file.lastModified, size: file.size, warn: '' };
      if (handle) await DB.kset('xlh_' + meta.id, handle);
      const n = await xlStore(meta, rows, k => $('#xst').textContent = `${k.toLocaleString('tr-TR')} satır kaydedildi…`);
      const cur = await xlFiles();
      if (prev && prev.id !== meta.id) { await xlDeleteKeys(await DB.p(DB.tx('excel').getAllKeys(xlRange(prev.id)))); await DB.del('kv', 'xlh_' + prev.id); }
      const out = cur.filter(f => f.id !== meta.id && (!prev || f.id !== prev.id)); const at = prev ? cur.findIndex(f => f.id === prev.id) : -1;
      at >= 0 ? out.splice(at, 0, meta) : out.push(meta);
      await DB.kset('excelFiles', out); xlReset();
      toast(`${n.toLocaleString('tr-TR')} satır yüklendi.${handle ? ' Bu dosya artık otomatik takipte.' : ''} Excel dosyanız değiştirilmedi.`, 5000); nav('settings');
    };
  };
  draw();
}
/* ---------- Otomatik güncelleme: Excel dosyaları ve Drive klasörü (sadece okuma) ---------- */
const AUTO = { busy: null, need: 0, last: 0, lastDrive: 0 };
async function xlRefreshOne(meta, ask) {
  const h = await DB.kget('xlh_' + meta.id); if (!h) return 'yok';
  let p = await h.queryPermission({ mode: 'read' });
  if (p !== 'granted' && ask) p = await h.requestPermission({ mode: 'read' });
  if (p !== 'granted') return 'izin';
  let file; try { file = await h.getFile(); } catch (e) { meta.missing = true; return 'bulunamadi'; }
  meta.missing = false;
  if (file.lastModified === meta.lastModified && file.size === meta.size) return 'ayni';
  let sheets; try { sheets = xlRead(await file.arrayBuffer()); } catch (e) { meta.warn = 'Dosya şu an okunamadı (Excel\'de açık ya da kaydediliyor olabilir). Birazdan tekrar denenecek.'; return 'hata'; }
  const sh = sheets.find(s => s.n === meta.sheet) || sheets.sort((a, b) => b.rows.length - a.rows.length)[0];
  const hdrIdx = xlHeaderIdx(sh.rows);
  const headers = meta.map.map((_, i) => hdrIdx >= 0 ? excelCellToStr(sh.rows[hdrIdx][i]) : '');
  meta.warn = '';
  if (sh.n !== meta.sheet) meta.warn = `"${meta.sheet}" sayfası bulunamadı, "${sh.n}" sayfası okundu. Gerekirse "Sütunları düzelt"e basın.`;
  else if ((meta.headers || []).some(Boolean) && headers.join('|') !== meta.headers.join('|')) meta.warn = 'Excel\'deki sütun başlıkları değişmiş. Aramada yanlış sütun görürseniz "Sütunları düzelt"e basın.';
  if (meta.hdrIdx != null) meta.hdrIdx = hdrIdx;
  meta.sheet = sh.n;
  await xlStore(meta, sh.rows);
  meta.lastModified = file.lastModified; meta.size = file.size;
  return 'guncellendi';
}
async function autoRefresh(ask = false, force = false) {
  if (AUTO.busy) return AUTO.busy;
  AUTO.busy = (async () => {
    const res = { xl: 0, drive: 0, need: 0 };
    try {
      const fs = (await xlFiles()).filter(f => f.auto); const changed = [];
      for (const f of fs) { const r = await xlRefreshOne(f, ask); if (r === 'guncellendi') res.xl++; if (r === 'izin') res.need++; changed.push(f); }
      if (changed.length) await xlSaveFiles(changed);
      if (res.xl) { xlReset(); await loadExcel(); }
      if (await DB.kget('driveHandle')) {
        if (force || Date.now() - AUTO.lastDrive > 10 * 60 * 1000) {
          const h = await driveHandle(ask);
          if (h) { try { res.drive = await indexDrive(h, null, true); AUTO.lastDrive = Date.now(); } catch (e) { console.warn('drive', e); } } else res.need++;
        }
      }
      AUTO.need = res.need; AUTO.last = Date.now();
      if (res.xl) toast(`Excel'deki yenilikler alındı (${res.xl} dosya).`, 4000);
      if (res.xl || res.drive) SEARCH_REFRESH && SEARCH_REFRESH();
    } catch (e) { console.warn('otomatik güncelleme', e); }
    finally { autoBar(); }
    return res;
  })();
  try { return await AUTO.busy; } finally { AUTO.busy = null; }
}
/* İzin isteme: tarayıcı bunu sadece tıklama anında yapar. Önce hepsine izin istenir, sonra okunur. */
async function askAutoPermission() {
  const hs = []; for (const f of await xlFiles()) { if (f.auto) { const h = await DB.kget('xlh_' + f.id); if (h) hs.push(h); } }
  const d = await DB.kget('driveHandle'); if (d) hs.push(d);
  for (const h of hs) { try { if ((await h.queryPermission({ mode: 'read' })) !== 'granted') await h.requestPermission({ mode: 'read' }); } catch (e) { } }
  const sh = await DB.kget('syncHandle'); if (sh) { try { if ((await sh.queryPermission({ mode: 'readwrite' })) !== 'granted') await sh.requestPermission({ mode: 'readwrite' }); } catch (e) { } }
}
function autoBar() {
  const b = $('#autobar'); if (!b) return;
  if (AUTO.need) { b.style.display = ''; b.innerHTML = `<b>Excel ve Drive'daki yenilikler</b> için tarayıcı izin istiyor.<br><button class="btn s p" id="autook">İzin ver</button>`; $('#autook').onclick = async () => { await askAutoPermission(); AUTO.need = 0; await autoRefresh(false, true); await syncNow(false); }; }
  else { b.style.display = AUTO.last ? '' : 'none'; b.innerHTML = AUTO.last ? `🔄 Excel ve Drive kontrol edildi: ${hhmm(new Date(AUTO.last))}${SY.last ? `<br>🏠 Hastane ↔ ev eşitlendi: ${hhmm(new Date(SY.last))}` : ''}` : ''; }
}
let SEARCH_REFRESH = null;
function guessRole(vals, header) {
  const h = norm(header);
  if (h) {
    if (/\bSOYAD/.test(h) && /\bAD\b|\bADI\b/.test(h)) return 'adsoyad';
    if (/SOYAD/.test(h)) return 'soyad'; if (/^AD\b|^ADI\b|\bISIM/.test(h)) return 'ad';
    if (/PROTOKOL/.test(h)) return 'protokol'; if (/TARIH/.test(h)) return 'tarih'; if (/BOLUM|SERVIS|KLINIK/.test(h)) return 'bolum';
    if (/TC|KIMLIK|^NO$|NUMARA/.test(h)) return 'no';
    if (/KURUM|TIP|SGK/.test(h)) return 'tip'; if (/KLASOR|DOSYA|^AY$/.test(h)) return 'klasor'; if (/KUTU/.test(h)) return 'kutu'; if (/NOT|ACIKLAMA/.test(h)) return 'not';
    if (/TC|KIMLIK|^NO$|NUMARA/.test(h)) return 'no';
  }
  const v = vals.filter(x => x !== '' && x != null); if (v.length < 3) return '';
  const s = v.map(excelCellToStr);
  const frac = f => s.filter(f).length / s.length;
  if (v.filter(x => x instanceof Date).length / v.length > .6 || frac(x => /^\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}$/.test(x)) > .6) return 'tarih';
  if (frac(x => /^\d{4}-\d{2}/.test(x)) > .6) return 'klasor';
  if (frac(x => /^(SGK|UCRETLI|ÜCRETLİ|HASTANE|PERSONEL|ÖZEL|OZEL)/i.test(norm(x))) > .5) return 'tip';
  if (frac(x => /(DOGUM|CERRAHI|ANESTEZI|KDS|COCUK|YBU|DAHILIYE|SERVIS|POL)/.test(norm(x))) > .4) return 'bolum';
  if (frac(x => /^\d{5,9}$/.test(x)) > .6) return 'protokol';
  if (frac(x => /^\d{10,11}$/.test(x)) > .6) return 'no';
  if (frac(x => /^\d{1,4}$/.test(x)) > .6) return 'kutu';
  if (frac(x => /^[A-Za-zÇĞİÖŞÜçğıöşü .]{2,30}$/.test(x)) > .7) return 'isim';
  if (frac(x => x.length > 18) > .4) return 'not';
  return '';
}
async function backup(withFiles) {
  toast('Yedek hazırlanıyor…', 10000);
  const data = { app: 'arsivAsistani', version: VERSION, date: new Date().toISOString(), docs: await DB.all('docs'), inj: await DB.all('inj'), reqs: await DB.all('reqs'), excelFiles: (await xlFiles()).map(({ id, name, sheet, count, date }) => ({ id, name, sheet, count, date })) };
  const z = new JSZip(); z.file('kayitlar.json', JSON.stringify(data));
  if (withFiles) for (const d of data.docs) { const f = await DB.get('files', d.id); if (f) z.file(`pdf/${d.id}.pdf`, f.blob); }
  download(await z.generateAsync({ type: 'blob' }), `ArsivAsistani_yedek_${fileDate(isoToday())}${withFiles ? '' : '_kayitlar'}.zip`);
  await DB.kset('lastBackup', isoToday()); toast('Yedek indirildi. USB belleğe ya da güvenli bir yere kopyalayın.', 6000);
}
async function autoBackup() {
  try {
    const root = await outHandle(false); if (!root) return;
    const today = isoToday(); if ((await DB.kget('lastAutoBackup')) === today) return;
    const data = { app: 'arsivAsistani', version: VERSION, date: new Date().toISOString(), docs: await DB.all('docs'), inj: await DB.all('inj'), reqs: await DB.all('reqs') };
    await writeToOut(root, `yedekler/kayitlar_${fileDate(today)}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }));
    await DB.kset('lastAutoBackup', today);
  } catch (e) { console.warn('otomatik yedek', e); }
}
async function restore(file) {
  if (!confirm('Yedekteki kayıtlar programa geri yüklenecek. Aynı kayıtlar varsa yedektekiyle değiştirilir. Devam edilsin mi?')) return;
  try {
    let data, z = null;
    if (/\.json$/i.test(file.name)) data = JSON.parse(await file.text());
    else { z = await JSZip.loadAsync(file); data = JSON.parse(await z.file('kayitlar.json').async('string')); }
    await DB.putMany('docs', data.docs || []); await DB.putMany('inj', data.inj || []); await DB.putMany('reqs', data.reqs || []);
    if (z) for (const d of data.docs || []) { const f = z.file(`pdf/${d.id}.pdf`); if (f) await DB.put('files', { id: d.id, blob: new Blob([await f.async('uint8array')], { type: 'application/pdf' }) }); }
    toast('Yedek geri yüklendi.'); nav('home');
  } catch (e) { toast('Yedek okunamadı: ' + e.message, 6000); }
}

/* ---------- Yardım ---------- */
VIEWS.help = async (m) => {
  m.innerHTML = `<h2>Nasıl kullanılır?</h2><p class="sub">Kısa ve adım adım.</p>
  <div class="row noprint" style="margin-bottom:14px"><button class="btn p" id="tourgo">▶ Tanıtım turunu başlat</button><button class="btn" id="hprint">🖨️ Bu kılavuzu yazdır</button></div>
  <div class="card"><h3>İlk kurulum (bir kez)</h3><ol>
    <li><b>Ayarlar ve Yedek</b> sayfasında <b>Excel dosyası ekle</b>'ye basıp Excel dosyanızı seçin. Program sütunları tahmin eder, yanlış olan varsa düzeltip <b>Listeyi yükle</b>'ye basın. Birden fazla Excel dosyanız varsa her birini aynı şekilde ekleyin. Excel dosyalarınız değişmez.</li>
    <li>Excel'e yeni satır yazıp kaydettiğinizde program bunu kendisi fark eder, tekrar yüklemeniz gerekmez. Tarayıcı bazen "izin" isterse soldaki menünün altındaki <b>İzin ver</b> düğmesine basın.</li>
    <li>Bilgisayarda Google Drive klasörü varsa onu da seçin. Program bu klasörü sadece okur.</li>
    <li>İsterseniz yeni, boş bir klasör oluşturup "Programın kendi klasörü" olarak seçin. İsimlendirilmiş PDF'ler oraya da kaydedilir.</li></ol></div>
  <div class="card"><h3>Her gün: gelen orderları işlemek</h3><ol>
    <li>Zımbaları sökün. Tarihleri ayırmanıza gerek yok, desteyi olduğu gibi tarayın.</li>
    <li><b>PDF İşle</b> sayfasında PDF'i kutuya sürükleyin. Program barkodlu her sayfayı yeni hasta sayar, onamlı (4 sayfa) ve onamsız (2 sayfa) evrakları kendisi ayırır.</li>
    <li>Bitince <b>Kontrol Et</b> sayfasına bakın. Programın emin olamadıklarını orada görürsünüz: etiket resmine bakıp ismi düzeltin ve <b>Enter</b>'a basın.</li>
    <li>Bir evrak yanlışlıkla bir öncekine eklenmişse (barkodu okunamadıysa) sayfasının altındaki <b>Buradan ayır</b> düğmesine basın.</li></ol></div>
  <div class="card"><h3>Hasta aramak</h3><p><b>Ara</b> sayfasına ismin bir kısmını, protokol numarasını ya da tarihi yazın ("ayse cakirtas", "4100231", "01.12.2026"). Sonuçlar Excel listesinden, programdaki evraklardan, enjeksiyon kayıtlarından ve Drive klasöründen birlikte gelir. Evrakların yanındaki kutuları işaretleyip <b>Tek PDF yap</b> derseniz hastanın tüm evrakı tek dosyada birleşir.</p></div>
  <div class="card"><h3>Sesle giriş 🎤</h3><p>Yazı kutularının yanındaki 🎤 düğmesine basıp konuşun, söyledikleriniz kutuya yazılır. <b>Kontrol Et</b> sayfasında <b>F2</b>'ye basıp "Ayşe Gül Çakırtaş, 1 Aralık 2026, protokol 4100231" deyin, isim, tarih ve protokol birlikte dolar. Doğruysa "kaydet" deyin. Barkodsuz evraklar için <b>Sesle Kayıt</b> sayfasını kullanın: evrakı okuyun, kayıt düşsün. Sonradan taranırsa PDF o kayda bağlanır. Ses bilgisayardan dışarı gönderilmez.</p></div>
  <div class="card"><h3>Enjeksiyon onamı</h3><p>Hastayı yazın, doktorun yazdığı tarihi ve gün sayısını girip <b>Günleri oluştur</b>'a basın. Hasta geldikçe o günü "yapıldı" olarak işaretleyin, isterseniz o günün onamını PDF olarak ekleyin. Hasta hangi tarihten aranırsa aransın bütün günler birlikte görünür.</p></div>
  <div class="card"><h3>Evrak talepleri</h3><p>Bir yerden evrak istendiğinde <b>Talepler</b> sayfasına yazın. Evrakları arayıp talebe ekleyin, <b>Tek PDF yap</b> ile gönderime hazırlayın, gönderince durumu "Gönderildi" yapın. Böylece kime ne verildiği kayıtlı kalır.</p></div>
  <div class="card"><h3>Evde kaldığınız yerden devam etmek</h3><ol>
    <li>Bir kez kurulur: Google Drive'da <b>yeni, boş</b> bir klasör açın ("Arşiv Asistanı Eşitleme"). Hastanede <b>Ayarlar ve Yedek → Hastane ↔ ev</b> bölümünde "Hastane"yi seçin, bir şifre yazın, <b>Klasörü seç ve başlat</b> ile o klasörü seçin.</li>
    <li>Evde programı açın, aynı yerde "Ev"i seçin, <b>aynı şifreyi</b> yazıp aynı klasörü seçin. Kayıtlar ve PDF'ler gelir.</li>
    <li>Bundan sonra bir şey yapmanız gerekmez: iki bilgisayar da açıkken kendiliğinden eşitlenir. Tarayıcı izin isterse sol menünün altındaki <b>İzin ver</b>'e basın.</li>
    <li>Program sadece bu yeni klasöre şifreli dosya yazar, öbür Drive klasörlerinize dokunmaz.</li>
    <li>Evdeki bilgisayarda Excel dosyalarını bir kez eklemeniz gerekir.</li></ol></div>
  <div class="card"><h3>Önemli</h3><ul>
    <li>Kayıtlar bu bilgisayarda, tarayıcının içinde durur. Tarayıcı geçmişini temizlerken <b>"site verileri / çerezler"</b> seçeneğini işaretlemeyin.</li>
    <li>Haftada bir <b>Ayarlar ve Yedek</b> sayfasından yedek alın.</li>
    <li>Hep aynı bilgisayarda ve aynı tarayıcıda (Chrome ya da Edge) kullanın.</li>
    <li>Hasta bilgileri internete gönderilmez.</li></ul></div>`;
  $('#tourgo').onclick = () => startTour(); $('#hprint').onclick = () => window.print();
};

/* ---------------- başlat ---------------- */
async function start() {
  $('nav').innerHTML = `<h1>📁 Arşiv Asistanı<small>Sürüm ${VERSION}</small></h1>` + PAGES.map(([p, t]) => `<button data-p="${p}"><span>${t}</span><span class="badge" style="display:none"></span></button>`).join('') + `<div class="foot"><div style="margin-bottom:8px">Yazı boyutu: <button class="fz" data-fz="-1">A−</button> <button class="fz" data-fz="1">A+</button></div>Hasta bilgileri bu bilgisayardan dışarı gönderilmez.</div><div id="autobar" class="autobar" style="display:none"></div>`;
  $$('.fz').forEach(b => b.onclick = async () => { const s = Math.min(1.6, Math.max(0.8, ((await DB.kget('fontScale')) || 1) + 0.1 * b.dataset.fz)); await DB.kset('fontScale', +s.toFixed(2)); applyFontScale(); });
  $$('nav button[data-p]').forEach(b => b.onclick = () => nav(b.dataset.p));
  $('#modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
  try { await DB.open(); } catch (e) { $('main').innerHTML = `<div class="badbox">Program verisi açılamadı: ${esc(e.message)}. Lütfen Google Chrome ya da Microsoft Edge ile açın.</div>`; return; }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => { });
  applyFontScale();
  await nav('home');
  if (!(await DB.kget('tourDone'))) setTimeout(() => startTour(), 600);
  autoBackup();
  setTimeout(() => autoRefresh(false, true), 2500);
  setInterval(() => autoRefresh(false), 3 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - AUTO.last > 60 * 1000) autoRefresh(false); });
  /* hastane <-> ev eşitleme: açılışta, 2 dakikada bir, pencereye dönünce; sekme kapanırken son değişiklikler yazılır */
  setTimeout(() => syncNow(false), 4000);
  setInterval(() => syncNow(false), 2 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') syncNow(false, true); else if (Date.now() - SY.last > 30 * 1000) syncNow(false); });
  /* yazı okuma motorunu arka planda hazırla */
  setTimeout(() => getOcr().catch(e => console.warn('OCR hazırlanamadı', e)), 1500);
}
window.addEventListener('DOMContentLoaded', start);
window.__arsiv = { DB, norm, findDates, guessName, dateFromFilename, processPdfFile, getOcr, readBarcode, loadExcel, XL, autoRefresh, xlFiles, AUTO, excelImport, DRIVE, get syncNow() { return syncNow; }, get sySetup() { return sySetup; }, get SY() { return SY; }, get parseSpoken() { return parseSpoken; }, get spokenDate() { return spokenDate; } };
