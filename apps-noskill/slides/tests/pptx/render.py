import sys, warnings
warnings.simplefilter('ignore')
import fitz
pdf, outdir = sys.argv[1], sys.argv[2]
doc = fitz.open(pdf)
print('pages', len(doc))
for i, page in enumerate(doc):
    page.get_pixmap(matrix=fitz.Matrix(1.0, 1.0)).save(f'{outdir}/page{i + 1}.png')
