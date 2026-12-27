"""Índice de una guía para mandarlo por WhatsApp: python3 indice.py <guia.pdf> <guia.json> <carpeta> (requiere pymupdf).
Deja indice.jpg (la página "Contenido") e indice.json (los temas de cada unidad, para que la IA sepa qué trae)."""
import json
import sys
import unicodedata
import fitz

pdf, js, out = sys.argv[1:4]
g = json.load(open(js))
norm = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if c.isalnum())
p = fitz.open(pdf)[2]
t = norm(p.get_text())
temas = [f['titulo'] for u in g['unidades'] for f in u['fichas']]
faltan = [x for x in temas if norm(x) not in t]
if not t.startswith('contenido') or faltan:
    sys.exit(f"la página 3 no es el índice completo: faltan {len(faltan)} temas {faltan[:2]}")
z = 1400 / p.rect.width
p.get_pixmap(matrix=fitz.Matrix(z, z)).save(f"{out}/indice.jpg", jpg_quality=85)
json.dump([{'unidad': u['titulo'], 'temas': [f['titulo'] for f in u['fichas']]} for u in g['unidades']], open(f"{out}/indice.json", 'w'), ensure_ascii=False)
print(f"{len(temas)} temas")
