// Makes GO_LIVE_CHECKLIST.pdf (printable, with tick boxes) from GO_LIVE_CHECKLIST.md.  node docs/build_checklist_pdf.mjs
import { chromium } from '../e2e/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const md = fs.readFileSync(path.join(here, 'GO_LIVE_CHECKLIST.md'), 'utf8').split('\n');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\*(.+?)\*/g, '<i>$1</i>');
let html = '', list = false;
const close = () => { if (list) { html += '</ul>'; list = false; } };
for (const line of md) {
  if (line.startsWith('# ')) { close(); html += `<h1>${inline(line.slice(2))}</h1>`; }
  else if (line.startsWith('## ')) { close(); html += `<h2>${inline(line.slice(3))}</h2>`; }
  else if (line.startsWith('- [ ] ')) { if (!list) { html += '<ul>'; list = true; } html += `<li><span class="box"></span><span>${inline(line.slice(6))}</span></li>`; }
  else if (line.startsWith('- ')) { if (!list) { html += '<ul class="plain">'; list = true; } html += `<li>${inline(line.slice(2))}</li>`; }
  else if (line.trim()) { close(); html += `<p>${inline(line)}</p>`; }
}
close();
const css = `@page{size:A4;margin:14mm 14mm 16mm}*{box-sizing:border-box}body{font:10.5pt/1.45 -apple-system,"Inter","Segoe UI",sans-serif;color:#1f2937;margin:0}
h1{font-size:19pt;color:#064e3b;margin:0 0 3mm}h2{font-size:12.5pt;color:#065f46;border-bottom:1.5px solid #10b981;padding-bottom:1mm;margin:6mm 0 2mm;break-after:avoid}
p{margin:1.5mm 0}ul{list-style:none;padding:0;margin:1mm 0}li{display:flex;gap:3mm;align-items:flex-start;margin:1.2mm 0;break-inside:avoid}
ul.plain li{display:list-item;list-style:disc;margin-left:5mm}.box{flex:none;width:4mm;height:4mm;border:1.4px solid #065f46;border-radius:1mm;margin-top:1mm}
code{background:#f3f4f6;padding:0 1mm;border-radius:1mm;font-size:9.5pt}`;
const out = path.join(here, 'GO_LIVE_CHECKLIST.html');
fs.writeFileSync(out, `<!doctype html><html><head><meta charset="utf-8"><title>Trevo real-world checklist</title><style>${css}</style></head><body>${html}</body></html>`);
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + out); await p.waitForTimeout(500);
await p.pdf({ path: path.join(here, 'GO_LIVE_CHECKLIST.pdf'), format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8px;color:#9ca3af;width:100%;text-align:center">Trevo Restaurant · real-world checklist · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>', margin: { top: '14mm', bottom: '16mm', left: '14mm', right: '14mm' } });
await p.setViewportSize({ width: 794, height: 1123 }); await p.screenshot({ path: '/tmp/checklist.png', fullPage: true });
await b.close(); fs.rmSync(out);
console.log('GO_LIVE_CHECKLIST.pdf', Math.round(fs.statSync(path.join(here, 'GO_LIVE_CHECKLIST.pdf')).size / 1024), 'KB');
