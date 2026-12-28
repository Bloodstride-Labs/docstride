import {readFile} from 'node:fs/promises'
import {createDocstride} from './web/docstride.mjs'
export {createDocstride}
export async function load(){
  return createDocstride(await readFile(new URL('./web/docstride.wasm',import.meta.url)))
}
