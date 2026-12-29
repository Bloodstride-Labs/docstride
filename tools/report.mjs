import {readFile,writeFile,stat} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {createDocstride} from '../web/docstride.mjs'
const api=await createDocstride(await readFile(new URL('../web/docstride.wasm',import.meta.url)))

export function run(input){
  if(input?.pivot!==undefined){
    if(['sheets','sections','partition','panels','fields','groupBy'].some(key=>Object.hasOwn(input,key)))
      throw TypeError('Supply one pivot or one layout mode')
    input={groups:api.pivot(input.groups,input.pivot),title:input.title??'Cross-tab report'}
  }
  // Opt-in grouped report. Preserve exact integer totals and group order.
  if(input?.groupBy!==undefined){
    const {groupBy,sum,groups,fields}=input
    if(typeof groupBy!=='string'||!groupBy||typeof sum!=='string'||!sum||sum===groupBy||
       !Array.isArray(groups)||!groups.length||groups.length>10000||
       ['panels','sections','partition','sheets'].some(key=>Object.hasOwn(input,key)))
      throw TypeError('Supply one record array, a groupBy key and a distinct sum key')
    const buckets=new Map()
    for(const [i,row] of groups.entries()){
      if(!row||typeof row!=='object'||Array.isArray(row)||!Object.hasOwn(row,groupBy)||
        !Object.hasOwn(row,sum)||typeof row[groupBy]!=='string'||!row[groupBy].trim()||
        /[\x00-\x1f]/.test(row[groupBy]))throw TypeError('Invalid group at record '+(i+1))
      const label=row[groupBy],value=row[sum]
      if(!buckets.has(label)){
        if(buckets.size>=999)throw RangeError('Too many report groups')
        buckets.set(label,{rows:[],count:0,total:0n})
      }
      const bucket=buckets.get(label)
      bucket.rows.push(row)
      if(value===null)continue
      if(!Number.isSafeInteger(value)&&!(typeof value==='string'&&/^(0|-?[1-9][0-9]{0,29})$/.test(value)))
        throw TypeError('Expected an exact integer or null at record '+(i+1))
      bucket.total+=BigInt(value)
      bucket.count++
    }
    const summary=[],details=[]
    for(const [group,{rows,count,total}] of buckets){
      const part='Group '+(details.length+1)
      summary.push({part,group,rows:rows.length,count,total:count?String(total):null})
      details.push({title:part,groups:rows,fields,pageBreakBefore:true,
        paragraphs:['Group: '+group,'Valid readings: '+count+' of '+rows.length,
          'Total: '+(count?String(total):'No readings')],layout:input.layout})
    }
    input={sections:[{title:'Summary',groups:summary},...details]}
  }
  // Select before cell conversion. An omitted field never reaches the writer.
  function selectFields(source){
    if(source?.fields===undefined)return source
    const {fields,groups}=source
    if(!Array.isArray(fields)||!fields.length||fields.length>16||
       !Array.isArray(groups)||groups.length>10000)throw RangeError('Invalid report field list or row count')
    const used=new Set()
    const plan=Array.from(fields,spec=>{
      if(!spec||typeof spec!=='object'||Array.isArray(spec))throw TypeError('Expected field descriptors')
      const {key,label=key,optional=false}=spec
      if(typeof key!=='string'||!key||typeof label!=='string'||!label||label!==label.trim()||
        typeof optional!=='boolean'||used.has(label.toLowerCase())||
        /^(0|[1-9][0-9]*)$/.test(label)&&Number(label)<4294967295)
        throw TypeError('Use distinct nonnumeric output names and explicit source keys')
      used.add(label.toLowerCase())
      return {key,label,optional}
    })
    const output=Array.from(groups,(row,i)=>{
      if(!row||typeof row!=='object'||Array.isArray(row))throw TypeError('Invalid source record '+(i+1))
      return Object.fromEntries(plan.map(({key,label,optional})=>{
        if(Object.hasOwn(row,key))return [label,row[key]]
        if(optional)return [label,null]
        throw Error('Missing '+key+' at record '+(i+1))
      }))
    })
    return {...source,groups:output,columns:plan.map(x=>x.label)}
  }
  const multi=input?.sections!==undefined
  const sections=multi?input.sections:[{
    title:Array.isArray(input)?'Record report':input?.title??'Group report',
    groups:Array.isArray(input)?input:input?.groups,
    fields:input?.fields,
    bullets:input?.bullets,
    subsections:input?.subsections
  }]
  if(!Array.isArray(sections)||!sections.length||sections.length>1000)
    throw RangeError('Expected 1 to 1000 sections')
  const configured=sections.some(s=>s?.layout!==undefined)
  const geometry=[],output=[]
  let size=0
  function push(line) {
    size+=line.length+(output.length?1:0)
    if(size>1048576||output.length>=10000)throw RangeError('Report exceeds document limits')
    output.push(line)
  }
  if(multi&&input.fields!==undefined)throw Error('Supply fields on each section')
  for(const [index,original] of sections.entries()){
    const section=selectFields(original)
    if(!section||typeof section!=='object')throw TypeError('Invalid section '+(index+1))
    const rows=section.groups
    const record=r=>r!==null&&typeof r==='object'&&!Array.isArray(r)
    if(!Array.isArray(rows)||!rows.length||!record(rows[0])||rows.length>10000)
      throw TypeError('Expected 1 to 10000 records or a grouped report')
    const keys=Object.keys(rows[0])
    if(keys.length<2||keys.length>16)throw RangeError('Expected 2 to 16 columns')
    function cell(x,row){
      if(x===null)return ''
      if(!['string','number','boolean'].includes(typeof x)||!String(x).isWellFormed()||
        (typeof x==='number'&&(!Number.isFinite(x)||(Number.isInteger(x)&&!Number.isSafeInteger(x))))||
        /[\u0000-\u001f]/.test(String(x)))throw TypeError('Invalid cell in row '+row)
      return String(x)
    }
    if(keys.some(k=>!k.trim()||k!==k.trimEnd()||k!==k.trimStart()))throw Error('Use nonempty trimmed column names')
    const header=keys.map(k=>cell(k,0))
    const data=rows.map((row,i)=>{
      if(!record(row)||Object.keys(row).length!==keys.length||!keys.every(k=>Object.hasOwn(row,k)))
        throw Error('Columns differ in row '+(i+1))
      return keys.map(k=>cell(row[k],i+1))
    })
    const title=section.title
    if(typeof title!=='string'||!title.trim())throw Error('Use a nonempty title')
    const lines=[header,...data].map((row,i)=>{
      const text=row.join('\t')
      if(text.startsWith('# '))throw Error('Heading marker in first cell at row '+i)
      return text
    })
    if(section.pageBreakBefore!==undefined&&typeof section.pageBreakBefore!=='boolean')
      throw TypeError('Expected boolean pageBreakBefore')
    if(configured){
      const layout=section.layout===undefined?{}:section.layout
      if(!record(layout))throw TypeError('Expected layout object')
      const {orientation='portrait',margin=1440,widths=[]}=layout
      if(!['portrait','landscape'].includes(orientation)||!Number.isInteger(margin)||margin<0||margin>5000||
         !Array.isArray(widths)||(widths.length&&widths.length!==keys.length)||
         !Array.from(widths).every(w=>Number.isInteger(w)&&w>0&&w<=16838)||
         widths.reduce((a,b)=>a+b,2*margin)>(orientation==='portrait'?11906:16838))
        throw RangeError('Invalid printable area for section '+(index+1))
      geometry.push(Number(orientation==='landscape'),margin,widths.length,...widths)
    }else if(index&&section.pageBreakBefore)push('---')
    push('# '+cell(title,0))
    if(!multi)push('Records: '+rows.length)
    const paragraphs=section.paragraphs===undefined?[]:section.paragraphs
    if(!Array.isArray(paragraphs))throw TypeError('Expected paragraphs')
    for(const paragraph of paragraphs){
      if(typeof paragraph!=='string'||paragraph==='---'||/^#{1,2} /.test(paragraph))
        throw TypeError('Expected plain paragraphs without layout markers')
      push(cell(paragraph,0))
    }
    function bulletList(items){
      if(items===undefined)return
      if(!Array.isArray(items))throw TypeError('Expected an array of bullet items')
      for(const text of items){
        if(typeof text!=='string'||!text.trim())throw TypeError('Expected a nonempty bullet item')
        push('- '+cell(text,0))
      }
    }
    bulletList(section.bullets)
    if(section.subsections!==undefined){
      if(!Array.isArray(section.subsections))throw TypeError('Expected subsections')
      for(const entry of section.subsections){
        if(typeof entry?.title!=='string'||!entry.title.trim()||!Array.isArray(entry.paragraphs))
          throw TypeError('Expected subsection title and paragraphs')
        push('## '+cell(entry.title,0))
        for(const text of entry.paragraphs){
          if(typeof text!=='string'||text==='---'||/^#{1,2} /.test(text))
            throw TypeError('Invalid subsection text')
          push(cell(text,0))
        }
        bulletList(entry.bullets)
      }
    }
    for(const line of lines)push(line)
  }
  return api.write(output.join('\n'),Uint32Array.from(geometry))
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const [source,...options]=process.argv.slice(2)
    if(!source)throw Error('Usage: node tools/report.mjs INPUT report.docx')
    const info=await stat(source)
    if(!info.isFile()||info.size>8*1024*1024)throw Error('Expected a regular file within the size limit')
    const raw=await readFile(source)
    if(raw.length>8*1024*1024)throw Error('File grew beyond the size limit')
    const input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw))
    if(options.length!==1)throw Error('Supply one new output filename')
    await writeFile(options[0],run(input),{flag:'wx'})
  }catch(error){
    console.error(error.message)
    process.exitCode=1
  }
}
