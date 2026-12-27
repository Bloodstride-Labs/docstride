import sys
from docx import Document
doc = Document(sys.argv[1])
assert doc.paragraphs[0].style.name == 'Heading 1'
assert doc.paragraphs[0].text == 'Café & <news>'
assert doc.tables[0].cell(1,1).text == '12'
assert doc.paragraphs[-1].text == 'Done'
assert 'w:type="page"' in doc.element.xml
print("Independent reader passed")
