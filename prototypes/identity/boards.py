"""Writes the identity boards: python3 boards.py <fonts dir> <out dir>. Needs fonttools."""
import json, math, sys, os
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
FONTS, OUT = (sys.argv[1:3] + ["../fonts", "."])[:2] if len(sys.argv) > 2 else ("../fonts", ".")
IMG = {'light': '/_blob/040e428e25552f2b14b4b9ecd8272551', 'dark': '/_blob/5dda996fca57bf1989aaf639c42120f4'}

# ---- type as outlines
_f = {}
def font(name, **axes):
    k = (name, *sorted(axes.items()))
    if k not in _f:
        f = TTFont(f'{FONTS}/{name}.ttf')
        _f[k] = instancer.instantiateVariableFont(f, axes) if axes else f
    return _f[k]
def outline(f, text, track=0):
    gs, cmap = f.getGlyphSet(), f.getBestCmap(); pen = SVGPathPen(gs, ntos=lambda v: f'{v:.0f}'); b = BoundsPen(gs); x = 0
    for ch in text:
        g = gs[cmap[ord(ch)]]; t = (1, 0, 0, -1, x, 0)
        g.draw(TransformPen(pen, t)); g.draw(TransformPen(b, t)); x += g.width + track
    return pen.getCommands(), b.bounds
def word(f, text, fill, style, track=0):
    d, (x0, y0, x1, y1) = outline(f, text, track)
    return f'<svg role="img" aria-label="{text}" viewBox="{x0:.0f} {y0:.0f} {x1-x0:.0f} {y1-y0:.0f}" style="display: block; {style}"><path d="{d}" fill="{fill}"/></svg>'
WIDTHS = [62, 70, 78, 86, 94, 102, 110, 118, 125]
def fit(text, x, y, w, h, fill, wght=800):
    """The word drawn so its ink fills the box exactly, in the width of Archivo that needs the least stretching."""
    best = None
    for wd in WIDTHS:
        d, (x0, y0, x1, y1) = outline(font('Archivo', wdth=wd, wght=wght), text)
        sx, sy = w/(x1-x0), h/(y1-y0); c = abs(math.log(sx/sy))
        if best is None or c < best[0]: best = (c, d, x0, y0, sx, sy)
    _, d, x0, y0, sx, sy = best
    return f'<path transform="translate({x-x0*sx:.2f} {y-y0*sy:.2f}) scale({sx:.4f} {sy:.4f})" d="{d}" fill="{fill}"/>'
def fitbox(rows, w, h, fill, bg, pad, style='', label=None, wght=800):
    n = len(rows); g = pad*.7; rh = (h-2*pad-g*(n-1))/n
    p = ''.join(fit(r, pad, pad+i*(rh+g), w-2*pad, rh, fill, wght) for i, r in enumerate(rows))
    r = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ''
    return f'<svg role="img" aria-label="{label or " ".join(rows)}" viewBox="0 0 {w} {h}" style="display: block; {style}">{r}{p}</svg>'

# ---- marks
def tapemark(px, c, deep, extra=''):
    r = lambda x, y, w, h, f: f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{f}"/>'
    return (f'<svg role="img" aria-label="DryFit mark" width="{px}" height="{px}" viewBox="0 0 100 100" style="display: block; flex: none; {extra}">'
      + r(2,14,84,18,c)+r(68,2,18,84,c)+r(14,68,84,18,c)+r(14,14,18,84,c)
      + ''.join(r(x,y,18,18,deep) for x, y in ((14,14),(68,14),(68,68),(14,68))) + '</svg>')
def rule(x0, y0, x1, y1, w, fill, ink, sw, ticks=10, pin=True):
    L = math.hypot(x1-x0, y1-y0); a = math.degrees(math.atan2(y1-y0, x1-x0)); o = w*.5
    s = f'<g transform="translate({x0:.1f} {y0:.1f}) rotate({a:.2f})"><rect x="{-o:.1f}" y="{-w/2:.1f}" width="{L+2*o:.1f}" height="{w:.1f}" rx="{w*.5:.1f}" fill="{fill}" stroke="{ink}" stroke-width="{sw}"/>'
    if ticks:
        k = (L-2*o)/ticks
        s += f'<path d="{"".join(f"M{o+i*k:.1f} {w/2:.1f}v{-w*(.52 if i%5==0 else .3):.1f}" for i in range(ticks+1))}" stroke="{ink}" stroke-width="{sw*.8:.2f}" fill="none"/>'
    if pin: s += f'<circle cx="0" cy="0" r="{w*.15:.1f}" fill="{ink}"/>'
    return s + '</g>'
D = [(20, 11), (20, 89), (57, 84), (82, 50), (57, 16)]
def rulermark(px, fill, ink, ticks=True, extra=''):
    w, sw = (17, 2.2) if ticks else (20, 2.6)
    p = ''.join(rule(*D[(i+1) % 5], *D[i], w, fill, ink, sw, (10 if i == 0 else 5) if ticks else 0, ticks) for i in (1, 3, 0, 2, 4))
    return f'<svg role="img" aria-label="DryFit mark" width="{px}" height="{px}" viewBox="4 -2 94 104" style="display: block; flex: none; {extra}">{p}</svg>'

# ---- the sample Living room with its Furnishing "Summer seating", millimetres, y up as in the model
FOOT = [(0,0),(6000,0),(6000,3000),(3500,3000),(3500,5000),(0,5000)]
pts = lambda ps: ' '.join(f'{x},{-y}' for x, y in ps)
SOLID = [((0,0),(3600,0)),((4500,0),(6000,0)),((6000,0),(6000,3000)),((6000,3000),(3500,3000)),((3500,3000),(3500,5000)),((3500,5000),(3000,5000)),((1800,5000),(0,5000)),((0,5000),(0,0))]
LEAVES = 'M4500 0V-900A900 900 0 0 1 3600 0M3000 -5000V-4200A800 800 0 0 0 2200 -5000M1800 -5000V-4600A400 400 0 0 1 2200 -5000'
SIZES = [('3.60',1800,0,0,1),('0.90',4050,0,0,1),('1.50',5250,0,0,1),('6.00',3000,0,0,2),('3.00',6000,1500,-90,1),('2.50',4750,3000,0,-1),('2.00',3500,4000,-90,1),
         ('≈ 1.80',900,5000,0,-1),('≈ 1.20',2400,5000,0,-1),('≈ 0.50',3250,5000,0,-1),('3.50',1750,5000,0,-2),('5.00',0,2500,-90,-1)]
INNER = [('1.00',900,3600,0,1),('1.20',400,4200,-90,-1),('0.50',2250,2000,0,1),('≈ 0.50',2600,2650,-90,1)]
DIST = [('0.40',1400,1800,4325,0),('1.25',2250,3500,4325,0),('0.45',4550,5000,2025,1),('≈ 1.20',2900,4100,2072,1)]
ARM, SIDE = (3700,650,4500,1450), (1800,4100,2250,4550)
def sizes(ls, ink, fam, off, step, fs=140, weight=500):
    s = ''
    for t, x, y, r, k in ls:
        d = (off+(abs(k)-1)*step)*(1 if k > 0 else -1)
        X, Y = (x+d, -y) if r else (x, -y+d)
        s += f'<text x="{X}" y="{Y}" dy=".35em" text-anchor="middle"{f""" transform="rotate(-90 {X} {Y})" """ if r else ""}>{t}</text>'
    return f'<g font-family="{fam}" font-size="{fs}" font-weight="{weight}" fill="{ink}">{s}</g>'
def frame(body, vb='-780 -5780 7560 6560'):
    return f'<svg role="img" aria-label="Plan of the Living room with its Furnishing Summer seating" viewBox="{vb}" style="display: block; width: 100%; max-width: 730px; height: auto; margin: auto">{body}</svg>'
def tapebox(b, c, deep, w=95, o=95):
    x0, y0, x1, y1 = b; h = w/2; r = lambda x, y, a, e, f: f'<rect x="{x}" y="{-y-e}" width="{a}" height="{e}" fill="{f}"/>'
    return (r(x0-h-o,y1-h,x1-x0+w+o,w,c)+r(x1-h,y0-h,w,y1-y0+w+o,c)+r(x0-h,y0-h,x1-x0+w+o,w,c)+r(x0-h,y0-h-o,w,y1-y0+w+o,c)
        + ''.join(r(x-h,y-h,w,w,deep) for x in (x0,x1) for y in (y0,y1)))

def plan_model(t):
    k = 130; f = "'Familjen Grotesk', 'Trebuchet MS', sans-serif"; s = f'<rect x="-780" y="-5780" width="7560" height="6560" fill="{t["cork"]}"/>'
    s += f'<polygon points="{pts(FOOT)}" fill="{t["floor"]}"/>'
    walls = [(-k,-k,3600,0),(4500,-k,6000+k,0),(6000,-k,6000+k,3000+k),(3500,3000,6000+k,3000+k),(3500,3000,3500+k,5000+k),(3000,5000,3500+k,5000+k),(-k,5000,1800,5000+k),(-k,-k,0,5000+k)]
    s += ''.join(f'<rect x="{a}" y="{-d}" width="{c-a}" height="{d-b}" fill="{t["board"]}"/>' for a, b, c, d in walls)
    s += f'<path d="{LEAVES}" fill="none" stroke="{t["edge"]}" stroke-width="14"/>'
    s += ''.join(f'<rect x="400" y="{-3600-200*(i+1)}" width="1000" height="200" fill="#ffffff" fill-opacity="{t["step"]}" stroke="{t["edge"]}" stroke-width="10"/>' for i in range(6))
    s += f'<rect x="1900" y="-2900" width="700" height="500" fill="{t["board"]}" fill-opacity=".55"/><rect x="2000" y="-2400" width="500" height="400" fill="{t["chimney"]}"/>'
    s += f'<rect x="1800" y="-4550" width="450" height="450" fill="{t["pick"]}"/>' + tapebox(SIDE, t['red'], t['redDeep'], 80, 70) + tapebox(ARM, t['red'], t['redDeep'])
    for n, a, b, c, up in DIST:
        w = 190; m = (a+b)/2
        s += (f'<rect x="{c-w/2}" y="{-b}" width="{w}" height="{b-a}" fill="{t["tape"]}"/><text x="{c}" y="{-m}" dy=".35em" transform="rotate(-90 {c} {-m})"' if up else
              f'<rect x="{a}" y="{-c-w/2}" width="{b-a}" height="{w}" fill="{t["tape"]}"/><text x="{m}" y="{-c}" dy=".35em"') + f' text-anchor="middle" font-family="{f}" font-weight="600" font-size="146" fill="#ffffff">{n}</text>'
    s += sizes(SIZES, t['onCork'], f, 285, 190) + sizes(INNER, t['onFloor'], f, 120, 0, 126)
    s += f'<text x="4100" y="-1050" dy=".35em" text-anchor="middle" font-family="{f}" font-size="150" font-weight="600" fill="{t["onFloor"]}">Armchair</text>'
    return frame(s)
def plan_rule(t):
    f = "'Barlow', 'DIN Alternate', 'Arial Narrow', sans-serif"
    s = f'<polygon points="{pts(FOOT)}" fill="{t["floor"]}"/>'
    s += f'<path d="{LEAVES}" fill="none" stroke="{t["ink"]}" stroke-width="12"/>'
    s += ''.join(f'<line x1="{a[0]}" y1="{-a[1]}" x2="{b[0]}" y2="{-b[1]}" stroke="{t["ink"]}" stroke-width="34" stroke-linecap="square"/>' for a, b in SOLID)
    e = ''  # a tick each 100 mm outside every wall, a longer one each 500 mm
    n = len(FOOT)
    for i in range(n):
        (x0, y0), (x1, y1) = FOOT[i], FOOT[(i+1) % n]; L = math.hypot(x1-x0, y1-y0); dx, dy = (x1-x0)/L, (y1-y0)/L
        for j in range(0, int(L)+1, 100):
            l = 150 if j % 500 == 0 else 80; x, y = x0+dx*j, y0+dy*j; e += f'M{x:.0f} {-y:.0f}l{dy*l:.0f} {dx*l:.0f}'
    s += f'<path d="{e}" stroke="{t["ink"]}" stroke-width="9" fill="none"/>'
    s += f'<g fill="{t["bg"]}" stroke="{t["ink"]}" stroke-width="12"><rect x="400" y="-4800" width="1000" height="1200"/><path d="M400 -3800h1000M400 -4000h1000M400 -4200h1000M400 -4400h1000M400 -4600h1000"/><rect x="1900" y="-2900" width="700" height="500"/></g><rect x="2000" y="-2400" width="500" height="400" fill="{t["ink"]}"/>'
    for (x0,y0,x1,y1), sel in ((SIDE,1),(ARM,0)):
        s += f'<rect x="{x0}" y="{-y1}" width="{x1-x0}" height="{y1-y0}" fill="{t["sel"] if sel else t["bg"]}" stroke="{t["red"]}" stroke-width="30"/>'
    for lab, a, b, c, up in DIST:  # each Distance as the length of ruler that measures it
        L = b-a; w = 230; tk = ''.join(f'M{i} {w/2}v{-(30 if abs(i-L/2)<290 and L>=1000 else 80 if i%500==0 else 48)}' for i in range(100, L, 100))
        tr = f'translate({c} {-a}) rotate(-90)' if up else f'translate({a} {-c})'
        s += f'<g transform="{tr}"><rect y="{-w/2}" width="{L}" height="{w}" fill="#f6c700" stroke="#1d2124" stroke-width="12"/><path d="{tk}" stroke="#1d2124" stroke-width="10"/><text x="{L/2}" y="-28" dy=".35em" text-anchor="middle" font-family="{f}" font-weight="600" font-size="156" fill="#1d2124">{lab}</text></g>'
    s += sizes(SIZES, t['ink'], f, 270, 190, 150) + sizes(INNER, t['muted'], f, 125, 0, 135)
    s += f'<text x="4100" y="-1050" dy=".35em" text-anchor="middle" font-family="{f}" font-size="165" font-weight="500" fill="{t["ink"]}">Armchair</text>'
    return frame(s)
def plan_fit(t):
    f = "'Archivo', 'Helvetica Neue', Arial, sans-serif"
    s = f'<polygon points="{pts(FOOT)}" fill="{t["floor"]}"/><path d="{LEAVES}" fill="none" stroke="{t["ink"]}" stroke-width="14"/>'
    s += ''.join(f'<line x1="{a[0]}" y1="{-a[1]}" x2="{b[0]}" y2="{-b[1]}" stroke="{t["ink"]}" stroke-width="60" stroke-linecap="square"/>' for a, b in SOLID)
    box = lambda x, y, w, h, rows, bg, fg: f'<g transform="translate({x} {-y-h})"><rect width="{w}" height="{h}" fill="{bg}"/>' + ''.join(fit(r, 45, 45+i*((h-90-40*(len(rows)-1))/len(rows)+40), w-90, (h-90-40*(len(rows)-1))/len(rows), fg) for i, r in enumerate(rows)) + '</g>'
    s += box(400,3600,1000,1200,['stair'],t['fix'],t['ink']) + box(1900,2400,700,500,['plinth'],t['fix'],t['ink']) + box(2000,2000,500,400,['chim','ney'],t['ink'],t['floor'])
    s += box(3700,650,800,800,['Arm','chair'],t['red'],t['onRed']) + box(1800,4100,450,450,['Side','table'],t['red'],t['onRed']) + f'<rect x="1770" y="-4580" width="510" height="510" fill="none" stroke="{t["ink"]}" stroke-width="36"/>'
    for lab, a, b, c, up in DIST:  # each Distance's number fills the gap it measures, so a wider gap shows a larger number
        L = b-a; h = min(L*.42, 300); p = 50 if L < 1000 else 110
        s += f'<g transform="{f"translate({c} {-a}) rotate(-90)" if up else f"translate({a} {-c})"}"><path d="M8 {-h/2-20}V{h/2+20}M{L-8} {-h/2-20}V{h/2+20}" stroke="{t["ink"]}" stroke-width="14"/>{fit(lab, p, -h/2, L-2*p, h, t["ink"])}</g>'
    s += sizes(SIZES, t['muted'], f, 210, 190, 140, 600)
    return frame(s)

# ---- the Room page, laid out as the app lays it out today
NAV = [('Attic', ['Bedroom', 'Study']), ('Ground floor', ['Balcony', 'Kitchen', 'Kitchen-diner', 'Living room']), ('Cellar', ['Storage room'])]
def page(t, d):
    a = 'color: inherit; text-decoration: none;'
    nav = f'<a href="#overview" style="{a} padding: 6px 10px">Overview</a>'
    for st, rooms in NAV:
        nav += f'<div style="display: flex; flex-direction: column; gap: 2px"><a href="#storey" style="{a} padding: 6px 10px; font-weight: 600">{st}</a>' + ''.join(
            f'<a href="#room" {"aria-current=page " if r == "Living room" else ""}style="{a} padding: 6px 10px 6px 24px; {d["active"] if r == "Living room" else ""}">{r}</a>'.replace('aria-current=page', 'aria-current="page"') for r in rooms) + '</div>'
    sw = lambda label, items, on: f'<nav aria-label="{label}" style="display: flex; {d["switch"]}">' + ''.join(f'<a href="#view" {"aria-current=" + chr(34) + "page" + chr(34) if i == on else ""} style="{a} padding: 6px 12px; font-size: 14px; white-space: nowrap; {d["on"] if i == on else d["off"]}">{i}</a>' for i in items) + '</nav>'
    crumb = ' '.join(f'<a href="#up" style="{a} color: {t["muted"]}">{c}</a><span aria-hidden="true" style="color: {t["muted"]}">/</span>' for c in ('Homes', 'Sample home', 'Ground floor'))
    row = lambda p, s: f'<tr><td style="padding: 9px 0; border-top: 1px solid {t["line"]}">{p}</td><td style="padding: 9px 0; border-top: 1px solid {t["line"]}; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums">{s}</td></tr>'
    return f'''<div style="display: flex; flex-wrap: wrap; min-height: 100vh; background: {t["bg"]}; color: {t["ink"]}; font: 15px/1.4 {d["font"]}">
<div style="flex: 1 1 220px; box-sizing: border-box; padding: 16px 14px; display: flex; flex-direction: column; gap: 16px; background: {t["side"]}; color: {t["onSide"]}">
<div style="display: flex; align-items: center; gap: 12px; min-height: 40px">{d["mark"]}<span style="font-weight: 700; font-size: 17px">Sample home</span></div>
{nav}
<a href="#settings" style="{a} padding: 6px 10px; margin-top: auto">Settings</a>
</div>
<div style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column">
<header style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; padding: 14px 20px; border-bottom: 1px solid {t["line"]}">
<nav aria-label="Breadcrumb" style="display: flex; flex-wrap: wrap; gap: 8px">{crumb} <span aria-current="page" style="font-weight: 600">Living room</span></nav>
{sw("View", ["3D", "Plan"], "Plan")}{sw("Furnishing", ["Empty", "Stove shelf", "Summer seating"], "Summer seating")}
</header>
<main style="flex: 1; display: flex; flex-direction: column; {d["stage"]}">{d["plan"]}
<p style="margin: 0; padding: 8px 20px 14px; text-align: center; color: {d.get("foot", t["muted"])}">≈ 24.5 m² &nbsp; ≈ Unmeasured</p></main>
</div>
<aside style="flex: 1 1 250px; box-sizing: border-box; padding: 20px 18px; display: flex; flex-direction: column; gap: 22px; border-left: 1px solid {t["line"]}; background: {t["panel"]}">
<h1 style="margin: 0; font-size: 20px; line-height: 1.2">Summer seating</h1>
{d["verdict"]}
<table style="width: 100%; border-collapse: collapse; font-size: 14px"><caption style="text-align: left; padding-bottom: 8px; color: {t["muted"]}">Products, in mm</caption><tbody>{row("Armchair", "800 × 800 × 1000")}{row("Side table", "450 × 450 × 550")}</tbody></table>
</aside></div>'''
RAG = 'clip-path: polygon(0 0, 100% 0, calc(100% - 3px) 18%, 100% 34%, calc(100% - 4px) 52%, calc(100% - 1px) 70%, calc(100% - 4px) 86%, 100% 100%, 0 100%, 3px 84%, 0 66%, 4px 48%, 1px 30%, 4px 14%);'
CONF = '<ul style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px"><li>Armchair blocks door 1</li><li>Side table blocks door 2</li></ul>'

MODEL = {
 'light': dict(bg='#ffffff', side='#d9ddde', onSide='#232628', panel='#f1f3f3', ink='#232628', muted='#565c60', line='#c9cecf', cork='#cdb594', floor='#f1efea', board='#8f8b84', chimney='#45423e', edge='#232628', step='.8', pick='#cfe0ef', tape='#1f6bb0', deep='#154a7b', red='#c8352b', redDeep='#8c1f18', onCork='#232628', onFloor='#232628'),
 'dark': dict(bg='#1e2225', side='#15181a', onSide='#e9ebeb', panel='#262b2e', ink='#e9ebeb', muted='#a3abaf', line='#3a4145', cork='#a08a6a', floor='#dcdad4', board='#6d6a64', chimney='#2f2d2a', edge='#232628', step='.6', pick='#b9d0e4', tape='#1f6bb0', deep='#154a7b', red='#c8352b', redDeep='#8c1f18', onCork='#15181a', onFloor='#232628')}
RULE = {
 'light': dict(bg='#ffffff', side='#f6c700', onSide='#1d2124', panel='#ffffff', ink='#1d2124', muted='#565d62', line='#d3d7d9', floor='#f1f3f4', sel='#fbe48a', red='#c4201d'),
 'dark': dict(bg='#1d2124', side='#282e32', onSide='#eef0f1', panel='#1d2124', ink='#eef0f1', muted='#a7afb4', line='#3d454a', floor='#2a3034', sel='#5c5020', red='#ff7a70')}
FITS = {
 'light': dict(bg='#ffffff', side='#d9cff5', onSide='#2a1238', panel='#ffffff', ink='#2a1238', muted='#66527a', line='#d9cff5', floor='#eee9fb', fix='#d9cff5', red='#c4161c', onRed='#ffffff'),
 'dark': dict(bg='#1e0d29', side='#2f1840', onSide='#eee7fc', panel='#1e0d29', ink='#eee7fc', muted='#b9a6d1', line='#452a5a', floor='#2f1840', fix='#4a2e62', red='#ff7168', onRed='#1e0d29')}
FM, FR, FF = "'Familjen Grotesk', 'Trebuchet MS', sans-serif", "'Barlow', 'DIN Alternate', 'Arial Narrow', sans-serif", "'Archivo', 'Helvetica Neue', Arial, sans-serif"
def model_page(k):
    t = MODEL[k]; tc = t['tape'] if k == 'light' else '#5fa3dd'; dp = t['deep'] if k == 'light' else '#2f74b0'
    return page(t, dict(font=FM, mark=tapemark(36, tc, dp), active=f'background: {t["tape"]}; color: #ffffff; font-weight: 600; {RAG}', switch='gap: 2px', on=f'background: {t["tape"]}; color: #ffffff; font-weight: 600; {RAG}', off='', stage=f'background: {t["cork"]}', foot=t['onCork'], plan=plan_model(t),
      verdict=f'<div style="display: flex; flex-direction: column; gap: 12px; align-items: flex-start"><strong style="background: {t["red"]}; color: #ffffff; padding: 8px 16px; font-size: 18px; {RAG}">Does not fit</strong>{CONF}</div>'))
def rule_page(k):
    t = RULE[k]; on = 'background: #1d2124; color: #f6c700;' if k == 'light' else 'background: #f6c700; color: #1d2124;'
    ticks = f'<div aria-hidden="true" style="height: 12px; background: repeating-linear-gradient(90deg, {t["red"]} 0 2px, transparent 2px 10px)"></div>'
    return page(t, dict(font=FR, mark=rulermark(38, '#f6c700' if k == 'dark' else '#ffffff', '#1d2124', False), active=on+' font-weight: 600', switch=f'border: 1px solid {t["ink"]}', on=on+' font-weight: 600', off='', stage='', plan=plan_rule(t),
      verdict=f'<div style="display: flex; flex-direction: column; gap: 10px; color: {t["red"]}">{ticks}<strong style="font-size: 24px; line-height: 1.1; font-weight: 600">Does not fit</strong>{CONF}</div>'))
def fit_page(k):
    t = FITS[k]
    over = f'<svg role="img" aria-label="Does not fit" viewBox="0 0 250 196" style="display: block; width: 100%; max-width: 250px; height: auto; overflow: visible"><rect x="1.5" y="1.5" width="200" height="193" fill="none" stroke="{t["ink"]}" stroke-width="3"/>{fit("Does", 12, 14, 178, 44, t["red"])}{fit("not", 12, 68, 178, 42, t["red"])}{fit("fit", 12, 120, 224, 62, t["red"])}</svg>'
    return page(t, dict(font=FF, mark=fitbox(['Dry', 'Fit'], 40, 40, t['side'], t['onSide'], 5, 'width: 40px; height: 40px; flex: none', 'DryFit mark'), active=f'background: {t["onSide"]}; color: {t["side"]}; font-weight: 700', switch='gap: 2px', on=f'background: {t["ink"]}; color: {t["bg"]}; font-weight: 700', off='', stage='', plan=plan_fit(t),
      verdict=f'{over}<div style="font-weight: 500">{CONF}</div>'))

# ---- the boards
def sw(c, name, use, fg, style):
    return f'<div style="background: {c}; color: {fg}; padding: 14px 16px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-end; {style}"><strong style="font-size: 17px">{name}</strong><span style="font-size: 14px">{c}</span><span style="font-size: 14px">{use}</span></div>'
H2 = 'margin: 0; font-size: 22px; line-height: 1.2; font-weight: 600'
def model_board():
    fam = font('Familjen', wght=700); T, DP = '#1f6bb0', '#154a7b'
    tape = lambda c, s: f'<span style="background: {c}; color: #ffffff; padding: 9px 20px; font-size: 20px; font-weight: 600; {RAG}">{s}</span>'
    return f'''<div style="width: 1280px; height: 1720px; box-sizing: border-box; background: #ffffff; color: #232628; font: 17px/1.45 {FM}; display: flex; flex-direction: column">
<div style="position: relative; width: 1280px; height: 760px; background: #d9ddde"><img src="{IMG["light"]}" alt="A grey-board model of the Living room on a cork base. Blue tape outlines an armchair and a side table that fit, red tape an outline the open door runs into." style="position: absolute; inset: 0; width: 1280px; height: 760px; object-fit: cover">
<h1 style="position: absolute; left: 64px; top: 64px; margin: 0; display: flex; flex-direction: column; gap: 32px">{tapemark(148, T, DP)}{word(fam, "DryFit", "#232628", "width: 372px; height: auto", -8)}</h1>
<p style="position: absolute; left: 64px; bottom: 56px; margin: 0; width: 330px; font-size: 21px; line-height: 1.4">Grey board for what is built, cork for the ground it stands on, tape for what might stand there.</p></div>
<div style="display: grid; grid-template-columns: 300px 396px 392px; gap: 32px; padding: 48px 64px; height: 500px; box-sizing: border-box">
<div style="display: flex; flex-direction: column; gap: 24px"><h2 style="{H2}">Four strips of tape</h2>{tapemark(208, T, DP)}<div style="display: flex; align-items: flex-end; gap: 24px; margin-top: auto">{tapemark(64, T, DP)}{tapemark(32, T, DP)}{tapemark(16, T, DP)}<span style="font-size: 15px; color: #565c60">64, 32, 16 px</span></div></div>
<div style="display: flex; flex-direction: column; gap: 24px"><h2 style="{H2}">Materials, not theme colours</h2><div style="flex: 1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: 1.25fr 1fr 1fr">{sw("#cdb594", "Cork", "Ground, stage", "#232628", "grid-column: span 4")}{sw("#d9ddde", "Desk", "Sidebar", "#232628", "grid-column: span 2")}{sw("#8f8b84", "Board", "Walls", "#15181a", "grid-column: span 2")}{sw(T, "Blue tape", "Picked, linked", "#ffffff", "grid-column: span 2")}{sw("#c8352b", "Red tape", "Does not fit", "#ffffff", "grid-column: span 2")}</div></div>
<div style="display: flex; flex-direction: column; gap: 16px"><h2 style="{H2}">Familjen Grotesk</h2><div style="font-size: 84px; line-height: 1; font-weight: 700; letter-spacing: -.02em">Kitchen</div><div style="font-size: 32px; line-height: 1.2; font-weight: 500">Bedroom, Study, Storage room</div><p style="margin: 0">Notched joints and square cuts, like letters cut from board with a knife. Bold for names, regular for everything read twice.</p><div style="margin-top: auto; font-size: 32px; font-weight: 600; font-variant-numeric: tabular-nums">0.45 &nbsp; 1.25 &nbsp; ≈ 1.20</div></div>
</div>
<div style="position: relative; height: 460px; background: #1e2225; color: #e9ebeb; overflow: hidden"><img src="{IMG["dark"]}" alt="The same model on a dark desk." style="position: absolute; right: 0; top: 0; width: 775px; height: 460px; object-fit: cover">
<div style="position: absolute; left: 64px; top: 56px; bottom: 56px; width: 470px; display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start"><div style="display: flex; align-items: center; gap: 20px">{tapemark(64, "#5fa3dd", "#2f74b0")}{word(fam, "DryFit", "#e9ebeb", "width: 170px; height: auto", -8)}</div>
<div style="display: flex; flex-direction: column; gap: 14px; align-items: flex-start">{tape(T, "Side table, 0.45 from the wall")}{tape("#c8352b", "Armchair blocks door 1")}</div><p style="margin: 0; width: 330px">At night the desk goes dark. The model on it stays as it is.</p></div></div>
</div>'''
def rule_board():
    bar = font('Barlow-SemiBold'); Y, K = '#f6c700', '#1d2124'
    edge = ''.join(f'M{i*12.8:.1f} 0v{44 if i%10==0 else 30 if i%5==0 else 18}' for i in range(101))
    nums = ''.join(f'<text x="{i*128+8}" y="62" font-size="22" font-weight="600">{i*10}</text>' for i in range(10))
    segs = [('#f6c700','Ruler','Brand, measures',K),('#1d2124','Print','Text, walls','#ffffff'),('#ffffff','Sheet','Ground',K),('#f1f3f4','Floor','Rooms',K),('#c4201d','Red','Does not fit','#ffffff')]
    zig = ''
    for i, (c, n, u, fg) in enumerate(segs):
        x0, x1 = 60+i*232, 60+(i+1)*232; y0, y1 = (60, 118) if i % 2 == 0 else (118, 60); a = math.degrees(math.atan2(y1-y0, x1-x0)); L = math.hypot(x1-x0, y1-y0)
        zig += f'<g transform="translate({x0} {y0}) rotate({a:.2f})"><rect x="-37" y="-37" width="{L+74:.0f}" height="74" rx="37" fill="{c}" stroke="{K}" stroke-width="3"/><circle r="6" fill="{fg}"/><text x="26" y="-3" font-size="19" font-weight="600" fill="{fg}">{n} {c}</text><text x="26" y="19" font-size="17" font-weight="500" fill="{fg}">{u}</text></g>'
    return f'''<div style="width: 1280px; height: 1720px; box-sizing: border-box; background: #ffffff; color: {K}; font: 18px/1.45 {FR}; display: flex; flex-direction: column">
<div style="position: relative; height: 800px; background: {Y}; overflow: hidden">
<h1 style="position: absolute; left: 64px; top: 64px; margin: 0">{word(bar, "DryFit", K, "width: 520px; height: auto", -6)}</h1>
<p style="position: absolute; left: 64px; bottom: 150px; margin: 0; width: 400px; font-size: 24px; line-height: 1.35; font-weight: 500">The folding ruler in every kitchen drawer, bent into a D. It opens to the length it measures.</p>
<div style="position: absolute; right: 56px; top: 24px">{rulermark(650, "#ffffff", K)}</div>
<svg aria-hidden="true" viewBox="0 0 1280 76" style="position: absolute; left: 0; bottom: 0; width: 1280px; height: 76px; background: #ffffff; font-family: {FR}"><path d="{edge}" stroke="{K}" stroke-width="2"/>{nums}</svg></div>
<div style="display: grid; grid-template-columns: 640px 480px; gap: 32px; padding: 52px 64px 0; height: 400px; box-sizing: border-box">
<div style="display: flex; flex-direction: column; gap: 18px"><h2 style="{H2}">Barlow, drawn from road and plate lettering</h2><div style="font-size: 172px; line-height: .9; font-weight: 600; letter-spacing: -.02em">≈ 1.20</div><p style="margin: 0; width: 540px">Numbers lead. A size is set larger than its name, and ≈ stands before every one that was not measured.</p></div>
<div style="display: flex; flex-direction: column; gap: 18px"><h2 style="{H2}">Ticks at 0.10, longer at 0.50</h2><svg role="img" aria-label="A ruler 1.25 long, ticked each 0.10" viewBox="-4 -4 488 108" style="width: 480px; height: 106px"><rect width="480" height="96" fill="{Y}" stroke="{K}" stroke-width="3"/><path d="{"".join(f"M{i*38.4:.1f} 96v{-40 if i%5==0 else -22}" for i in range(1,13))}" stroke="{K}" stroke-width="3"/><text x="18" y="44" font-family="{FR}" font-size="36" font-weight="600" fill="{K}">1.25</text></svg>
<div style="display: flex; align-items: center; gap: 24px; margin-top: 12px">{rulermark(96, Y, K)}{rulermark(48, Y, K, False)}{rulermark(24, Y, K, False)}<span style="font-size: 16px; color: #565d62">No ticks below 64 px</span></div></div></div>
<svg role="img" aria-label="Colours: ruler yellow f6c700, print 1d2124, sheet white, floor f1f3f4, red c4201d" viewBox="0 0 1280 180" style="width: 1280px; height: 180px; font-family: {FR}">{zig}</svg>
<div style="flex: 1; background: {K}; color: #eef0f1; padding: 0 64px; display: flex; align-items: center; justify-content: space-between; gap: 40px"><div style="display: flex; align-items: center; gap: 24px">{rulermark(120, Y, K)}{word(bar, "DryFit", "#eef0f1", "width: 230px; height: auto", -6)}</div><div style="display: flex; flex-direction: column; gap: 8px; font-size: 26px; font-weight: 500; line-height: 1.3"><span>Side table, 0.45 from the wall</span><span style="color: #ff7a70">Armchair blocks door 1</span><span>Living room, ≈ 24.5 m²</span></div></div>
</div>'''
def fit_board():
    I, L, R = '#2a1238', '#d9cff5', '#c4161c'; k = .2
    P = [(['Wardrobe'],1400,600,0,0),(['Bed'],1200,2000,1500,0),(['Side','board'],1200,420,0,1580),(['Arm','chair'],800,800,300,690),(['Dining','table'],1200,800,2900,600),(['Shelf'],800,250,4650,0),(['Chair'],450,500,4350,850),(['Bench'],1500,500,2900,1500),(['Night','stand'],400,400,2800,0)]
    room = f'<rect x="4" y="4" width="1144" height="416" fill="#ffffff" stroke="{I}" stroke-width="8"/>'
    for rows, w, h, x, y in P:
        X, Y, W, H = 16+x*k, 12+y*k, w*k, h*k; p = 9; g = 7; rh = (H-2*p-g*(len(rows)-1))/len(rows)
        room += f'<rect x="{X}" y="{Y}" width="{W}" height="{H}" fill="{L}"/>' + ''.join(fit(r, X+p, Y+p+i*(rh+g), W-2*p, rh, I) for i, r in enumerate(rows))
    room += f'<rect x="1084" y="190" width="120" height="120" fill="{R}"/>' + fit('Tall', 1093, 199, 102, 47, '#ffffff') + fit('cabinet', 1093, 253, 102, 48, '#ffffff')
    logo = lambda w, h, rows, fg, bg, pad: fitbox(rows, w, h, fg, bg, pad, f'width: {w}px; height: {h}px; flex: none', 'DryFit')
    return f'''<div style="width: 1280px; height: 1720px; box-sizing: border-box; background: {L}; color: {I}; font: 17px/1.45 {FF}; display: flex; flex-direction: column">
<h1 style="margin: 0; padding: 64px 64px 0">{logo(1152, 330, ["DryFit"], I, None, 0)}</h1>
<div style="padding: 48px 64px 40px; display: flex; flex-direction: column; gap: 24px"><svg role="img" aria-label="Furniture seen from above, to scale, each name filling its piece. The tall cabinet runs through the wall." viewBox="0 0 1152 424" style="display: block; width: 1152px; height: 424px; overflow: visible">{room}</svg>
<p style="margin: 0; font-size: 24px; line-height: 1.35; font-weight: 600; width: 860px">Every name fills its piece, at true proportions. What does not fit turns red and runs through the wall.</p></div>
<div style="flex: 1; background: #ffffff; display: grid; grid-template-columns: 560px 560px; gap: 32px; padding: 48px 64px; box-sizing: border-box">
<div style="display: flex; flex-direction: column; gap: 24px"><h2 style="{H2}; font-weight: 700">One logo, any box</h2><div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start">{logo(400, 96, ["DryFit"], L, I, 14)}{logo(128, 96, ["Dry", "Fit"], I, L, 11)}{logo(96, 232, ["D", "ry", "Fit"], I, L, 11)}{logo(232, 232, ["Dry", "Fit"], L, I, 20)}<div style="display: flex; flex-direction: column; gap: 16px">{logo(168, 60, ["DryFit"], I, L, 9)}<div style="display: flex; align-items: flex-end; gap: 16px">{logo(64, 64, ["Dry", "Fit"], L, I, 7)}{logo(32, 32, ["Dry", "Fit"], L, I, 4)}{logo(16, 16, ["D"], L, I, 3)}</div><span style="font-size: 15px; color: #66527a">16 px keeps the D</span></div></div>{fitbox(["Armchair", "blocks door 1"], 560, 200, "#ffffff", R, 22, "width: 560px; height: 200px")}</div>
<div style="display: flex; flex-direction: column; gap: 20px"><h2 style="{H2}; font-weight: 700">Archivo, at whatever width it takes</h2><div style="display: flex; flex-direction: column; gap: 4px; font-size: 44px; line-height: 1.1; font-weight: 800"><span style="font-stretch: 62%">Living room, 6.00 by 5.00</span><span style="font-stretch: 100%">Kitchen-diner</span><span style="font-stretch: 125%">Balcony</span></div>
<div style="flex: 1; display: grid; grid-template-columns: 1.5fr 1.5fr 1fr 1.2fr">{sw(L, "Lilac", "Ground, floors", I, "")}{sw(I, "Aubergine", "Text, walls", "#ffffff", "")}{sw("#ffffff", "White", "Pages", I, f"border: 2px solid {L}")}{sw(R, "Red", "Does not fit", "#ffffff", "")}</div></div></div>
</div>'''

GF = {'m': 'Familjen+Grotesk:wght@400..700', 'r': 'Barlow:wght@400;500;600;700', 'f': 'Archivo:wdth,wght@62..125,400..900'}
def doc(title, fam, body, w, h):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={GF[fam].replace("&", "&amp;")}&amp;display=swap">
<style>
body{{margin:0}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def lum(c):
    v = [int(c[i:i+2], 16)/255 for i in (1, 3, 5)]; v = [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in v]; return .2126*v[0]+.7152*v[1]+.0722*v[2]
def cr(a, b):
    a, b = sorted((lum(a), lum(b)), reverse=True); return (a+.05)/(b+.05)
if __name__ == '__main__':
    os.makedirs(f'{OUT}/project', exist_ok=True)
    rows = [('Model and tape', 'm', 'Main', 'Model', model_board, model_page), ('Folding ruler', 'r', 'Ruler', 'Ruler', rule_board, rule_page), ('Fits or not', 'f', 'Fits', 'Fits', fit_board, fit_page)]
    boards, notes = {}, {}
    for i, (name, fam, main, stem, board, pg) in enumerate(rows):
        y = i*2140
        notes[f't{i}'] = dict(x=0, y=y-240, text=name, kind='title1', maxW=2640)
        for file, title, body, x, yy, w, h, extra in ((main, f'{name}: identity', board(), 0, y, 1280, 1720, {}), (f'{stem}Light', f'{name}: Room page, light', pg('light'), 1360, y, 1280, 800, {'expand': 'fill'}), (f'{stem}Dark', f'{name}: Room page, dark', pg('dark'), 1360, y+920, 1280, 800, {'expand': 'fill'})):
            open(f'{OUT}/project/{file}.dc.html', 'w').write(doc(title, fam, body, w, h)); boards[f'{file}.dc.html'] = dict(x=x, y=yy, w=w, h=h, title=title, **extra)
    idx = dict(v=3, createdOnFiles=dict(v=1, at='2026-12-25T14:00:00Z'), title='DryFit identity directions', launch=dict(view='canvas'), pages=[], boards=boards, order=list(boards), notes=notes, designSystems=[])
    json.dump(idx, open(f'{OUT}/project/canvas.json', 'w'), indent=1)
    for nm, th in (('model', MODEL), ('rule', RULE), ('fits', FITS)):
        for k, t in th.items():
            pairs = [('ink','bg'),('muted','bg'),('onSide','side'),('ink','panel'),('muted','panel')] + ([('onCork','cork'),('onFloor','floor')] if nm == 'model' else [('red','panel')]) + ([('onRed','red'),('muted','floor')] if nm == 'fits' else [])
            low = [(a, b, round(cr(t[a], t[b]), 2)) for a, b in pairs if cr(t[a], t[b]) < 4.5]
            if nm == 'model': low += [(a, 'white', round(cr(t[a], '#ffffff'), 2)) for a in ('tape', 'red') if cr(t[a], '#ffffff') < 4.5]
            print(nm, k, 'contrast', low or 'all at least 4.5')
