"""Portada + una unidad completa (la 3) de una guía: python3 unidad.py <guia.pdf> <salida.pdf> <guia.json> [unidad] (requiere pymupdf).
La recibe gratis quien no quiere pagar por adelantado (src/guias/unidad.js). Falla si las páginas no son las de esa unidad."""
import json
import sys
import unicodedata
import fitz

UNIDAD = int(sys.argv[4]) if len(sys.argv) > 4 else 3  # 3 = la misma que nombra src/guias/unidad.js
pdf, out, js = sys.argv[1:4]
g = json.load(open(js))
norm = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if c.isalnum())
antes = sum(1 + len(u['fichas']) for u in g['unidades'][:UNIDAD - 1])
u = g['unidades'][UNIDAD - 1]
ini = 3 + antes  # portada + 2 páginas de entrada (índice desde 0)
fin = ini + len(u['fichas'])
d = fitz.open(pdf)
if norm(u['titulo'])[:30] not in norm(d[ini].get_text()):
    sys.exit(f"la página {ini + 1} no es la unidad {UNIDAD}: {u['titulo']}")
if UNIDAD < len(g['unidades']) and fin + 1 < len(d) and norm(g['unidades'][UNIDAD]['titulo'])[:30] not in norm(d[fin + 1].get_text()):
    sys.exit(f"la unidad {UNIDAD} no termina en la página {fin + 1}")
# Documento nuevo: con select() el PDF seguía llevando por dentro las imágenes de toda la guía
n = fitz.open()
n.insert_pdf(d, from_page=0, to_page=0, links=False)
n.insert_pdf(d, from_page=ini, to_page=fin, links=False)
n.save(out, garbage=4, deflate=True)
print(f"{len(n)} páginas · {u['titulo']}")
