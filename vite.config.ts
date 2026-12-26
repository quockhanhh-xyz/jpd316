import { defineConfig, normalizePath, type Connect, type Plugin } from 'vite'
import { posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

const project = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(project, 'app')
const modules = resolve(project, 'node_modules')
// Match Vite's URL on both POSIX and Windows without widening the file allowlist.
const modulePrefix = posix.join('/@fs/', normalizePath(modules), '/')
const outDir = resolve(project, 'dist')
const host = '127.0.0.1'
const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:5173; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff',
}
function checkTree(dir:string) {
  if (lstatSync(dir).isSymbolicLink()) throw Error('Không dùng liên kết trong thư mục phục vụ.')
  for (const e of readdirSync(dir,{withFileTypes:true})) {
    if (e.isSymbolicLink()) throw Error('Phát hiện liên kết trong thư mục phục vụ.')
    if (e.isDirectory()) checkTree(resolve(dir,e.name))
  }
}
// This app uses hash routes. No server fallback or filesystem URL outside these assets.
function boundary(preview:boolean): Connect.NextHandleFunction {
  return (req,res,next) => {
    let path = ''
    try { path = decodeURIComponent((req.url || '').split('?')[0]) } catch { /* reject */ }
    const safe = path && !path.includes('..') && !/[\\%\0]/.test(path)
    const relative = path.startsWith(modulePrefix) ? path.slice(modulePrefix.length) : ''
    const core = path==='/assets/theme.js' || path==='/' || path==='/index.html'
    const built = /^\/assets\/train-[\w-]+\.svg$/.test(path) || /^\/assets\/[\w.-]+\.(js|css|woff2|png)$/.test(path)
    const dev = /^\/(@vite\/client|@react-refresh|src\/[\w/-]+\.(ts|tsx|css)|src\/demo\/station\.json|src\/art\/station\.png|src\/art\/train\.svg)$/.test(path)
      || /^(\.vite\/deps\/[\w.-]+\.js(?:\.map)?|@fontsource(?:-variable)?\/[\w-]+\/(?:files\/)?[\w.-]+\.(css|woff2)|vite\/dist\/client\/env\.mjs)$/.test(relative)
    const course = /^\/course\/(index\.json|books\/(0[1-9]|1[0-9]|20)\.json)$/.test(path)
    if (safe && (core || (preview ? built || course || path==='/licenses.txt' : dev))) return next()
    res.statusCode = 404
    res.end()
  }
}
const isolation:Plugin = {
  name:'local-demo-only',
  buildStart(){checkTree(root)},
  // A parser-blocking classic script must precede the deferred React bundle.
  transformIndexHtml(html) {
    return html.replace('</head>', '  <script src="./assets/theme.js"></script>\n</head>')
  },
  generateBundle(){
    this.emitFile({type:'asset',fileName:'assets/theme.js',source:readFileSync(resolve(root,'assets/theme.js'))})
  },
  configureServer(server){ server.middlewares.use(boundary(false)) },
  configurePreviewServer(server){ checkTree(outDir); server.middlewares.use(boundary(true)) },
}
export default defineConfig({
  root, base:'./', publicDir:false, envDir:false, appType:'mpa',
  cacheDir:resolve(modules,'.vite'), plugins:[isolation,react(),tailwind()],
  server:{host, port:5173, strictPort:true, cors:false, headers,
    fs:{strict:true,allow:[root,modules],deny:['**/.env*','**/*.pdf','**/local/**','**/lo-trinh/**','**/.git/**','**/*.md']}},
  preview:{host, port:4173, strictPort:true, cors:false, headers},
  build:{outDir,rollupOptions:{output:{manualChunks:{react:['react','react-dom/client'],validation:['zod'],scheduler:['ts-fsrs']}}},emptyOutDir:true,sourcemap:false,assetsInlineLimit:0},
})
