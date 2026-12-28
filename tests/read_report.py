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

from docx.enum.section import WD_ORIENT
mixed = Document(render({'sections': [
    {'title': 'One', 'groups': [{'a': 1, 'b': 2}]},
    {'title': 'Two', 'groups': [{'a': 3, 'b': 4}],
     'layout': {'orientation': 'landscape', 'margin': 720, 'widths': [5000, 8000]}}
]}))
assert len(mixed.sections) == 2
assert mixed.sections[0].orientation == WD_ORIENT.PORTRAIT
assert mixed.sections[1].orientation == WD_ORIENT.LANDSCAPE
assert mixed.sections[1].left_margin.twips == 720
assert [c.width.twips for c in mixed.tables[1].columns] == [5000, 8000]

outline = Document(render({'sections': [
    {'title': 'Review', 'subsections': [
        {'title': 'Notes & context', 'paragraphs': ['A < B']},
        {'title': 'Scope', 'paragraphs': ['Test']}],
     'groups': [{'a': 1, 'b': 2}], 'layout': {'orientation': 'landscape'}}
]}))
assert [p.text for p in outline.paragraphs if p.style.name == 'Heading 2'] == ['Notes & context', 'Scope']
assert len(outline.sections) == 1 and len(outline.tables) == 1
assert outline.paragraphs[2].text == 'A < B'

source = {'fields': [{'key': 'id', 'label': 'Order'}, {'key': 'qty', 'label': 'Units', 'optional': True}],
          'groups': [{'secret': 'omit-this', 'qty': 0, 'id': '001'}, {'id': '002', 'secret': 'omit-this'}]}

selected = Document(render(source))
assert [c.text for c in selected.tables[0].rows[0].cells] == ['Order', 'Units']
assert [c.text for c in selected.tables[0].rows[2].cells] == ['002', '']
assert 'omit-this' not in selected.element.xml

from zipfile import ZipFile
from xml.etree import ElementTree
file = render({'title':'Checklist', 'bullets':['First & last','Café'], 'groups':[{'a':'- literal','b':2}]})
doc = Document(file)
assert [p.text for p in doc.paragraphs if p._p.xpath('./w:pPr/w:numPr')] == ['First & last','Café']
assert doc.tables[0].cell(1,0).text == '- literal'
with ZipFile(file) as z:
    ns = {'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    tree = ElementTree.fromstring(z.read('word/numbering.xml'))
    assert tree.find('.//w:numFmt', ns).get('{'+ns['w']+'}val') == 'bullet'
    assert b'numbering.xml' in z.read('word/_rels/document.xml.rels')

payload = {'groupBy':'area','sum':'units','groups':[
    {'area':'East','units':'9007199254740993'}, {'area':'West','units':None},
    {'area':'East','units':2}, {'area':'North','units':-1}, {'area':'North','units':1}]}
book = Document(render(payload))
assert len(book.tables) == 4
assert [r.cells[-1].text for r in book.tables[0].rows[1:]] == ['9007199254740995','','0']
assert 'Group: East' in [p.text for p in book.paragraphs]
assert 'Total: No readings' in [p.text for p in book.paragraphs]
assert len(book.element.xpath('//w:br[@w:type="page"]'))==3
