const fs = require('fs');
const nm = p => fs.readFileSync(__dirname + '/node_modules/' + p, 'utf8');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const lib = (id, txt, type = 'text/javascript') => `<script ${id ? `id="${id}" ` : ''}type="${type}">\n${safe(txt)}\n</script>`;
const tur = fs.readFileSync(__dirname + '/node_modules/@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz').toString('base64');
const html = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; connect-src blob: data:; form-action 'none'">
<title>Arşiv Asistanı</title>
<style>${fs.readFileSync(__dirname + '/src/style.css', 'utf8')}</style>
</head><body>
<div id="app"><nav></nav><main></main></div><div id="toast"></div><div id="modal"></div>
${lib('', nm('pdfjs-dist/build/pdf.min.js'))}
${lib('', nm('pdf-lib/dist/pdf-lib.min.js'))}
${lib('', (() => { const z = nm('@zxing/library/umd/index.min.js'); const a = 'i=i.slice(2,i.length),i[n-1]=0'; if (!z.includes(a)) throw new Error('zxing yaması bulunamadı'); return z.replace(a, 'i.copyWithin(0,2),i[n-1]=0'); })())}
${lib('', nm('xlsx/dist/xlsx.full.min.js'))}
${lib('', nm('jszip/dist/jszip.min.js'))}
${lib('', nm('tesseract.js/dist/tesseract.min.js'))}
${lib('lib-pdfworker', nm('pdfjs-dist/build/pdf.worker.min.js'), 'text/plain')}
${lib('lib-tessworker', nm('tesseract.js/dist/worker.min.js'), 'text/plain')}
${lib('lib-tesscore', nm('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), 'text/plain')}
<script id="lib-tur" type="text/plain">${tur}</script>
${lib('', fs.readFileSync(__dirname + '/src/app.js', 'utf8') + '\n' + fs.readFileSync(__dirname + '/src/voice.js', 'utf8') + '\n' + fs.readFileSync(__dirname + '/src/transfer.js', 'utf8') + '\n' + fs.readFileSync(__dirname + '/src/sync.js', 'utf8') + '\n' + fs.readFileSync(__dirname + '/src/guide.js', 'utf8'))}
</body></html>`;
fs.mkdirSync(__dirname + '/dist', { recursive: true });
fs.writeFileSync(__dirname + '/dist/ArsivAsistani.html', html);
console.log('ok', (html.length / 1048576).toFixed(1), 'MB');
