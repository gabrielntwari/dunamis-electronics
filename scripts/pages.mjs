import {cpSync} from 'node:fs'
const root = new URL('../',import.meta.url)
for (const entry of ['public','functions','dispatch.js','worker.js','api.js','auth.js','shared.js','base.js']) {
  cpSync(new URL(entry,root),new URL('pages/'+entry,root),{recursive:true})
}
const commit = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || 'local'
const {default: products} = await import(new URL('pages/base.js',root))
if (!Array.isArray(products) || !products.length) throw Error('Missing product catalog')
console.log('Dunamis Pages build', commit, '—', products.length, 'products')
