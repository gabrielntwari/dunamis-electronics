import {cpSync} from 'node:fs'
const root = new URL('../',import.meta.url)
for (const entry of ['public','functions','dispatch.js','worker.js','api.js','shared.js','base.json']) {
  cpSync(new URL(entry,root),new URL('pages/'+entry,root),{recursive:true})
}
