import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {execute} from '../web/workbench/operation.mjs'
import {config} from '../web/workbench/config.mjs'
const sample=Object.fromEntries(config.fields.map(f=>[f.id,f.value]))
const check=(values={})=>execute({...sample,sample:true,...values},url=>readFile(url))
const result=await check()
assert.ok(result.report!==undefined||result.file)

assert.equal(result.rows[1].heading,'Update for Leo')
assert.equal(result.file.bytes[0],80)
await assert.rejects(check({template:'{{wrong}}'}))
await assert.rejects(check({people:'[]'}))

console.log('Docstride workbench checks passed')
