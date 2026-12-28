import {readFile,writeFile,stat} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {createDocstride} from '../web/docstride.mjs'
const api=await createDocstride(await readFile(new URL('../web/docstride.wasm',import.meta.url)))

export function run(input){
  const multi=input?.sections!==undefined
  const sections=multi?input.sections:[{
    title:Array.isArray(input)?'Record report':input?.title??'Group report',
    groups:Array.isArray(input)?input:input?.groups,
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
  for(const [index,section] of sections.entries()){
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
