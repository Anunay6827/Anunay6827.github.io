import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { profile } from './src/content.js'

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
// The full address the site will have, e.g. https://name.github.io/repo
const site = (process.env.SITE_URL || (host ? `https://${host}` : '')).replace(/\/+$/, '')
const base = site ? `${new URL(site).pathname.replace(/\/+$/, '')}/` : '/'

/** Title, description and the card shown when the link is shared. */
function linkPreview() {
  const title = profile.fullName, about = profile.role
  const og = {
    'og:type': 'website',
    'og:title': title,
    'og:description': about,
    ...(site && { 'og:url': `${site}/` }),
    'og:image': `${site}/preview.jpg`, // only works with a full address,
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': 'A small 3D building shaped like the letters A and K, full of screens and gadgets',
  }
  const meta = (attrs) => ({ tag: 'meta', attrs, injectTo: 'head' })
  return {
    name: 'link-preview',
    transformIndexHtml: (html) => ({
      html: html.replace(/<title>.*<\/title>/, () => `<title>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>`),
      tags: [
        meta({ name: 'description', content: about }),
        ...Object.entries(og).map(([property, content]) => meta({ property, content })),
        meta({ name: 'twitter:card', content: 'summary_large_image' }),
      ],
    }),
  }
}

/** GitHub Pages has no rewrites: give direct links to /text, /persona and the rest a page to load. */
function directLinks() {
  return {
    name: 'direct-links',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const { source } = bundle['index.html']
      for (const fileName of ['404.html', 'text.html', 'persona.html']) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}

export default defineConfig({ base, plugins: [react(), linkPreview(), directLinks()] })
