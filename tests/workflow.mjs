import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {run} from '../tools/report.mjs'
const raw=await readFile(new URL('../examples/input.json',import.meta.url))
const input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw))
assert.ok(run(input).length>200)
const rows=[{name:'East',number:4},{number:0,name:'West'}]
assert.deepEqual(run(rows),run([rows[0],{name:'West',number:0}]))
for(const bad of [[],[rows[0],{number:0,region:'West'}],[{a:'x',b:'bad\tcell'}],
  [{a:1,b:{}}],[{a:0,b:1e20}]])assert.throws(()=>run(bad))

console.log('docstride workflow checks passed')

for(const bad of [[],[{groups:rows}], [{title:'A',groups:rows,paragraphs:['---']}],
  [{title:'A',groups:rows,pageBreakBefore:1}]])assert.throws(()=>run({sections:bad}))

{
  const input={fields:[{key:'id',label:'Order'},{key:'units',label:'Units',optional:true}],
    groups:[{units:0,id:'001',extra:'omit-this'},{id:'002',extra:{nested:true}}]}
  assert.ok(run(input).length>100)
  assert.throws(()=>run({...input,groups:[{units:1}]}),/Missing id at record 1/)
  assert.throws(()=>run({...input,fields:[{key:'id'},{key:'id',label:'ID'}]}))
  assert.throws(()=>run({...input,fields:[]}))
  assert.throws(()=>run({...input,fields:[{key:'id',label:'0'}]}))
}

assert.throws(()=>run({groups:rows,bullets:['']}),/bullet/)
assert.throws(()=>run({groups:rows,bullets:['a\nb']}))

{
  const spec={groupBy:'name',sum:'number',groups:rows}
  assert.ok(run(spec).length>200)
  assert.throws(()=>run({...spec,groups:[{name:'A',number:0.5}]}),/record 1/)
  assert.throws(()=>run({...spec,groups:[{name:'A',number:2**54}]}))
  assert.throws(()=>run({...spec,sections:[]}))
}

// Keep the README example executable from a fresh checkout.
await import('../examples/first-run.mjs')

{
  const {load}=await import('../node.mjs')
  const lib=await load()
  const pivot={row:'zone',column:'kind',value:'units'}
  const groups=[{zone:'West',kind:'A',units:0},{zone:'East',kind:'B',units:null},
    {zone:'East',kind:'A',units:2147483647},{zone:'East',kind:'A',units:1}]
  assert.deepEqual(lib.pivot(groups,pivot),[
    {Group:'West',A:0,B:null,Total:0},
    {Group:'East',A:2147483648,B:null,Total:2147483648},
    {Group:'Total',A:2147483648,B:null,Total:2147483648}
  ])
  assert.deepEqual(lib.pivot(groups,{...pivot,mode:'count'})[2],{Group:'Total',A:3,B:0,Total:3})
  assert.ok(run({groups,pivot}).length>100)
  for(const kind of ['Group','A\nB','Total','0','a'])assert.throws(()=>run({groups:[...groups,{...groups[0],kind}],pivot}))
  assert.throws(()=>run({groups,pivot,fields:[]}))
  assert.throws(()=>run({groups:[{...groups[0],units:1.5}],pivot}))
}
