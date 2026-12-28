import sys
from docx import Document
doc=Document(sys.argv[1])
assert doc.paragraphs[0].text=='Group report'
assert len(doc.tables[0].rows)==3
assert doc.tables[0].cell(2,2).text=='-3'

from io import BytesIO
from pathlib import Path
import json
import subprocess

def render(payload):
    root = Path(__file__).resolve().parents[1]
    script = """
    import {run} from './tools/report.mjs'
    import {readFileSync} from 'node:fs'
    process.stdout.write(run(JSON.parse(readFileSync(0,'utf8'))))
    """
    return BytesIO(subprocess.check_output(['node', '--input-type=module', '-e', script],
                                            cwd=root, input=json.dumps(payload).encode()))


result = Document(render({'sections': [
    {'title': 'Summary & results', 'paragraphs': ['Café <North>'],
     'groups': [{'region': 'Québec & <East>', 'minimum': None}]},
    {'title': 'Details', 'pageBreakBefore': True, 'groups': [{'id': 'A', 'qty': 1, 'cost': 2}]},
    {'title': 'Totals', 'groups': [{'id': 'B', 'qty': 2}]}]}))
assert [p.text for p in result.paragraphs if p.style.name == 'Heading 1'] == ['Summary & results', 'Details', 'Totals']
assert result.paragraphs[1].text == 'Café <North>'
assert len(result.tables) == 3 and [len(t.columns) for t in result.tables] == [2, 3, 2]
assert len(result.tables[0].rows) == 2
assert [c.text for c in result.tables[0].rows[1].cells] == ['Québec & <East>', '']
assert len(result.element.xpath('//w:br[@w:type="page"]')) == 1
