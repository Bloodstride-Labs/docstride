import assert from 'node:assert/strict'
import {readFile, writeFile} from 'node:fs/promises'
import {createDocstride} from '../web/docstride.mjs'
const lib=await createDocstride(await readFile(new URL('../web/docstride.wasm',import.meta.url)))
const input="# Caf\u00e9 & <news>\r\nA paragraph.\r\nItem\tCount\nTea\t12\n A & <B> \t7\n---\nDone"
const file=lib.write(input)
assert.deepEqual(file,lib.write(input))
assert.equal(String.fromCharCode(...file.slice(0,2)),'PK')
for(const bad of ['',...["a\tb\nc\td\te","a\u0000"]])assert.throws(()=>lib.write(bad))
if(process.argv[2])await writeFile(process.argv[2],file)
console.log('Determinism, signature and rejection tests passed',file.length)
