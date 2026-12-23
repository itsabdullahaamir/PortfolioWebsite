import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { caseFiles } from './src/data/caseFiles.js'

const SITE = 'https://itsabdullahaamir.github.io/PortfolioWebsite/'
const HOME = ['index.html', 'Abdullah Aamir', 'Computer science student in Islamabad. Agents, graphs, research and teaching, with the work to show for it.']
// [file, title, description]. Pages answers 404 for a route with no file, and
// LinkedIn and WhatsApp show no preview for a 404, so each shared route gets one.
const PAGES = [
  ['game.html', 'Abdullah Aamir · The game', 'The same resume as a pixel-art story game you can walk around in.'],
  ['plain.html', 'Abdullah Aamir · Resume', 'The full resume on one page, with a PDF to download.'],
  ['chapters.html', 'Abdullah Aamir · Episodes', 'Education, teaching, leadership, competitions and projects, one room each.'],
  // public/design/ already exists as a folder, so this one has to live inside it.
  ['design/index.html', 'Abdullah Aamir · Design work', 'Identity systems and editorial design.'],
  ...caseFiles.map((c) => [`case/${c.id}.html`, `${c.title} · Case file`, `${c.tagline} ${c.result}. By ${c.meta.find((m) => m.label === 'Team').value}.`]),
]

const attr = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
const withPreview = (html, [file, title, description]) => html
  .replace(/<title>.*?<\/title>/, () => `<title>${attr(title)}</title>`)
  .replace(/<!-- link previews.*?-->/, () => [
    ['name="description"', description],
    ['property="og:type"', 'website'],
    ['property="og:title"', title],
    ['property="og:description"', description],
    ['property="og:url"', SITE + file.replace(/(index)?\.html$/, '')],
    ['property="og:image"', `${SITE}share-card.png`],
    ['property="og:image:width"', '1200'],
    ['property="og:image:height"', '630'],
    ['property="og:image:alt"', 'A pixel city at dusk with Abdullah Aamir at a desk in the one big lit window'],
    ['name="twitter:card"', 'summary_large_image'],
  ].map(([key, value]) => `<meta ${key} content="${attr(value)}" />`).join('\n    '))

const linkPreviews = {
  name: 'link-previews',
  apply: 'build',
  writeBundle({ dir }) {
    const html = readFileSync(join(dir, 'index.html'), 'utf8')
    if (!html.includes('<!-- link previews')) throw new Error('index.html lost its link preview marker')
    for (const page of [HOME, ...PAGES]) {
      mkdirSync(dirname(join(dir, page[0])), { recursive: true })
      writeFileSync(join(dir, page[0]), withPreview(html, page))
    }
  },
}

// https://vite.dev/config/
export default defineConfig({
  base: '/PortfolioWebsite/',
  plugins: [react(), tailwindcss(), linkPreviews],
})
