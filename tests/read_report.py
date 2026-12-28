import sys
from docx import Document
doc=Document(sys.argv[1])
assert doc.paragraphs[0].text=='Group report'
assert len(doc.tables[0].rows)==3
assert doc.tables[0].cell(2,2).text=='-3'
