"""Índice de una guía para mandarlo por WhatsApp (requiere pymupdf y Google Chrome):
  python3 indice.py <guia.pdf> <guia.json> <carpeta> [<guia.pdf> <guia.json> <carpeta> ...]
Deja indice.jpg (una hoja pensada para leerse en el celular) e indice.json (los temas de cada unidad, para que la IA sepa qué trae).
Los números de página se comprueban contra el PDF: si un tema no está donde dice, no se genera."""
import base64
import html
import json
import os
import subprocess
import sys
import tempfile
import unicodedata
import fitz

CHROME = os.environ.get('CHROME_PATH') or '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
W, H = 1240, 1440
COLOR = ['#0f766e', '#1d4ed8', '#6d28d9', '#b45309', '#be123c', '#047857', '#4338ca']
norm = lambda s: ''.join(c for c in unicodedata.normalize('NFKD', s.lower()) if c.isalnum())
e = html.escape

CSS = f"""@page{{size:{W}px {H}px;margin:0}}*{{box-sizing:border-box;margin:0}}body{{font-family:'Avenir Next','Avenir','Helvetica Neue',Arial,sans-serif;color:#0f172a;-webkit-print-color-adjust:exact}}
.p{{width:{W}px;height:{H}px;padding:0 46px 0;display:flex;flex-direction:column;page-break-after:always;overflow:hidden;background:#fff;border-top:14px solid #0f766e}}
.h{{display:flex;align-items:center;gap:26px;padding:24px 0 20px;border-bottom:3px solid #0f172a}}.h img{{height:148px;border-radius:6px;box-shadow:0 6px 16px rgba(15,23,42,.28)}}
.h .t{{flex:1}}.h .k{{font-size:21px;font-weight:700;letter-spacing:.16em;color:#ea580c}}.h h1{{font-size:43px;line-height:1.08;font-weight:800;letter-spacing:-.01em;margin:5px 0 8px}}
.h .m{{font-size:22px;color:#475569;font-weight:500}}.h .m b{{color:#0f766e;font-weight:700}}
.c{{flex:1;display:flex;gap:40px;padding:20px 0 14px;min-height:0}}.col{{flex:1;display:flex;flex-direction:column;justify-content:space-between;min-width:0}}
.u h2{{font-size:20.5px;line-height:1.15;font-weight:800;text-transform:uppercase;letter-spacing:.01em;padding-bottom:5px;border-bottom:2.5px solid;margin-bottom:4px;display:flex;gap:9px}}
.f{{display:flex;align-items:baseline;gap:8px;font-size:20.5px;line-height:1.2;font-weight:500;padding:3.4px 0}}.f i{{flex:1;border-bottom:2px dotted #cbd5e1;transform:translateY(-4px);min-width:14px}}.f b{{font-weight:700;color:#475569;font-variant-numeric:tabular-nums}}
.x{{background:#f0fdfa;border:2px solid #99f6e4;border-radius:14px;padding:18px 22px;font-size:21px;line-height:1.36;font-weight:500}}.x b{{color:#0f766e;font-weight:800}}
.z{{display:flex;justify-content:space-between;align-items:center;border-top:2px solid #e2e8f0;padding:13px 0 16px;font-size:20px;font-weight:600;color:#475569}}.z b{{color:#ea580c;font-weight:800}}"""


def preparar(pdf, js):
    g = json.load(open(js))
    d = fitz.open(pdf)
    unidades, n = [], 4
    for u in g['unidades']:
        n += 1
        fichas = []
        for f in u['fichas']:
            if norm(f['titulo']) not in norm(d[n - 1].get_text()):
                raise ValueError(f"«{f['titulo']}» no está en la página {n}")
            fichas.append((f['titulo'], n))
            n += 1
        unidades.append((u['titulo'], fichas))
    portada = d[0].get_pixmap(matrix=fitz.Matrix(300 / d[0].rect.width, 300 / d[0].rect.width)).tobytes('jpeg')
    return g, len(d), unidades, base64.b64encode(portada).decode()


def hoja(g, paginas, unidades, portada):
    total = sum(len(f) for _, f in unidades)

    def bloque(i):
        t, fs = unidades[i]
        filas = ''.join(f'<div class="f"><span>{e(a)}</span><i></i><b>{p}</b></div>' for a, p in fs)
        return f'<div class="u"><h2 style="color:{COLOR[i % 7]}"><span>{i + 1}.</span><span>{e(t)}</span></h2>{filas}</div>'
    mitad = (len(unidades) + 1) // 2
    caja = '<div class="x"><b>Cada tema es una ficha ilustrada</b> con el paso a paso, el dato clave y el error que debes evitar.</div>'
    pie = ' · '.join(x for x in [f"Edición {g['edicion']}" if g.get('edicion') else '', str(g.get('anio') or '')] if x)
    return f"""<section class="p"><div class="h"><div class="t"><div class="k">ÍNDICE COMPLETO</div><h1>{e(g['titulo'])}</h1><div class="m"><b>{paginas} páginas · {len(unidades)} unidades · {total} temas</b> · {e(pie)}</div></div><img src="data:image/jpeg;base64,{portada}"></div>
<div class="c"><div class="col">{''.join(bloque(i) for i in range(mitad))}</div><div class="col">{''.join(bloque(i) for i in range(mitad, len(unidades)))}{caja}</div></div>
<div class="z"><span>Todo lo que ves aquí está adentro, página por página.</span><b>{e(g.get('marca') or 'Guías Visuales Novika')}</b></div></section>"""


# Si un título largo hace que una columna no quepa, se achica la letra de esa hoja hasta que entre
AJUSTE = """<script>document.querySelectorAll('.p').forEach(p=>{const c=p.querySelector('.c');let z=1;const n=()=>[...p.querySelectorAll('.col')].some(k=>k.scrollHeight>k.clientHeight+1||[...k.children].reduce((a,x)=>a+x.offsetHeight,0)+12*(k.children.length-1)>k.clientHeight);
while(n()&&z>.8){z-=.02;p.querySelectorAll('.f,.u h2,.x').forEach(x=>x.style.fontSize=(20.5*z)+'px')}p.dataset.ok=n()?'0':'1'})</script>"""

if __name__ == '__main__':
    a = sys.argv[1:]
    listas, mal = [], 0
    for pdf, js, out in zip(a[0::3], a[1::3], a[2::3]):
        try:
            listas.append((preparar(pdf, js), out))
        except Exception as x:
            mal += 1
            print(f'{js}: {x}', file=sys.stderr)
    if listas:
        with tempfile.TemporaryDirectory() as tmp:
            open(f'{tmp}/i.html', 'w').write(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style>' + ''.join(hoja(*p) for p, _ in listas) + AJUSTE)
            subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-first-run', f'--user-data-dir={tmp}/perfil', '--no-pdf-header-footer', f'--print-to-pdf={tmp}/i.pdf', f'file://{tmp}/i.html'],
                           check=True, timeout=90, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            d = fitz.open(f'{tmp}/i.pdf')
            if len(d) != len(listas):
                sys.exit(f'salieron {len(d)} hojas y eran {len(listas)}')
            for pag, ((g, _, unidades, _), out) in zip(d, listas):
                falta = [t for _, fs in unidades for t, _ in fs if norm(t) not in norm(pag.get_text())]
                if falta:
                    mal += 1
                    print(f"{g['slug']}: no salió «{falta[0]}»", file=sys.stderr)
                    continue
                z = W / pag.rect.width
                pag.get_pixmap(matrix=fitz.Matrix(z, z)).save(f'{out}/indice.jpg', jpg_quality=88)
                json.dump([{'unidad': u, 'temas': [t for t, _ in fs]} for u, fs in unidades], open(f'{out}/indice.json', 'w'), ensure_ascii=False)
                print(f"{g['slug']}: {sum(len(f) for _, f in unidades)} temas")
    sys.exit(1 if mal else 0)
