import sys
from docx import Document
doc = Document(sys.argv[1])
assert doc.paragraphs[0].style.name == 'Heading 1'
assert doc.paragraphs[0].text == 'Café & <news>'
assert doc.tables[0].cell(1,1).text == '12'
assert len(doc.tables) == 1
table = doc.tables[0]
assert len(table.rows) == 3
assert len(table.rows[2].cells) == 2
literal, quantity = table.rows[2].cells
assert len(literal.paragraphs) == 1
assert literal.text == ' A & <B> '
assert quantity.text == '7'
assert doc.paragraphs[-1].text == 'Done'
assert 'w:type="page"' in doc.element.xml
print("Independent reader passed")
