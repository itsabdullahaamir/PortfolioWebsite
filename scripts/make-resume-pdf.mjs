// Writes both resumes through Chrome: the full record from /plain, and the
// one-page version from src/data/shortResume.js.
// Run `npm run dev` first, then `npm run resume:pdf` after any resume copy change.
// Needs Node 22+ (built-in WebSocket) and Chrome; set CHROME to override its path.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { profile } from '../src/data/profile.js';
import { shortResume } from '../src/data/shortResume.js';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.RESUME_URL ?? 'http://localhost:5173/PortfolioWebsite/plain';
const OUT = 'public/Abdullah-Aamir-Resume.pdf';
const SHORT_OUT = 'public/Abdullah-Aamir-Resume-Short.pdf';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rows = (list) => list.map(([title, when, text]) => `<div class="row"><b>${esc(title)}</b><span>${esc(when)}</span></div><p>${esc(text)}</p>`).join('');
const shortHtml = () => {
  const { email, location, links } = profile.contact;
  const contact = [esc(location), `<a href="mailto:${esc(email)}">${esc(email)}</a>`, ...links.map((l) => `<a href="${esc(l.url)}">${esc(l.url.replace('https://', ''))}</a>`)];
  const s = shortResume;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(profile.name)}, resume</title><style>
@page { size: A4; margin: 13mm 15mm }
* { margin: 0 } body { font: 9.6pt/1.38 Arial, sans-serif; color: #000 } a { color: inherit; text-decoration: none }
h1 { font-size: 20pt; line-height: 1.1 } h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .06em; border-bottom: 1px solid #000; margin: 9pt 0 4pt; padding-bottom: 1.5pt }
.row { display: flex; justify-content: space-between; gap: 12pt; margin-top: 4pt } .row span { white-space: nowrap } ul { padding-left: 13pt }
</style><h1>${esc(profile.name)}</h1><p>${contact.join(' &nbsp;|&nbsp; ')}</p><p style="margin-top:6pt">${esc(s.summary)}</p>
<h2>Education</h2>${rows(s.education)}<h2>Experience</h2>${rows(s.experience)}<h2>Projects</h2>${rows(s.projects)}
<h2>Awards</h2><ul>${s.awards.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
<h2>Skills</h2>${s.skills.map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('')}</html>`;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const dir = mkdtempSync(join(tmpdir(), 'resume-pdf-'));
const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${dir}`, '--remote-debugging-port=0', URL], { stdio: 'ignore' });
const exited = new Promise((r) => { chrome.on('exit', r); });
const timeout = setTimeout(() => { console.error('Timed out'); chrome.kill(); process.exit(1); }, 50000);

try {
  let port;
  while (!port) {
    await wait(200);
    try { [port] = readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n'); } catch { /* not up yet */ }
  }
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); pending.get(m.id)?.(m); };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    id += 1;
    pending.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression })).result.value;

  while (!(await evaluate("document.querySelectorAll('.dossier details').length"))) await wait(200);
  await wait(2000); // let the route transition release the page height
  const closed = await evaluate(
    "document.querySelectorAll('.dossier details').forEach((d) => { d.open = true; }); document.querySelectorAll('.dossier details:not([open])').length",
  );
  if (closed) throw new Error(`${closed} entries are still closed`);
  const print = async (file, maxPages = Infinity) => {
    const { data } = await send('Page.printToPDF', { preferCSSPageSize: true, paperWidth: 8.27, paperHeight: 11.69 });
    const pdf = Buffer.from(data, 'base64');
    const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
    if (!pages || pages > maxPages) throw new Error(`${file} came out at ${pages} pages`);
    writeFileSync(file, pdf);
    console.log(`Wrote ${file}, ${pages} pages`);
  };
  await print(OUT);

  await send('Page.enable');
  const { frameTree } = await send('Page.getFrameTree');
  await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: shortHtml() });
  await print(SHORT_OUT, 1);
} finally {
  clearTimeout(timeout);
  chrome.kill();
  await exited;
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
