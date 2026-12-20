"""Páginas 2 a 4 de la muestra de una guía como JPG: python3 vistas.py <muestra.pdf> <carpeta> (requiere pymupdf)."""
import sys
import fitz

pdf, out = sys.argv[1:3]
d = fitz.open(pdf)
for i in range(1, min(4, len(d))):
    z = 1080 / d[i].rect.width
    d[i].get_pixmap(matrix=fitz.Matrix(z, z)).save(f"{out}/vista{i}.jpg", jpg_quality=80)
