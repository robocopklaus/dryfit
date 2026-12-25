"""Writes the second round, Model and tape in three colourways: python3 colours.py <fonts dir> <out dir>, after boards.py."""
import json
import folding, motion
from boards import *
BLOB = dict(mat='/_blob/f6415827371e7535e447a93601a76b85', stage='/_blob/3ffb7206abd6f04dfe24160e41a08a6a', card='/_blob/ca68fadb295cc353ad32f17a71ecf6d9')
W = dict(
 mat=dict(name='Cutting mat', bg='#ffffff', side='#0a4a3b', onSide='#f2f5ea', panel='#ffffff', ink='#17231f', muted='#55635d', line='#d5ddd8', stage='#0f6b55', onStage='#f2f5ea', floor='#137259', onFloor='#f2f5ea', wall='#f0ede4', edge='#f2f5ea', block='#cfcabd', chimney='#17231f', tape='#ffc800', deep='#d99a00', tapeInk='#17231f', red='#d0231d', hero='#ffffff', grid='#5f9f86', ticks=True,
   text='Models are built on a cutting mat. Its grid is the scale of the room, and the tape measures as it marks.',
   sw=[('#0f6b55','Mat','Ground, stage'),('#0a4a3b','Mat, shaded','Sidebar'),('#ffc800','Tape','Picked, measured'),('#f0ede4','Board','Walls'),('#d0231d','Barrier','Does not fit')]),
 stage=dict(name='Stage', bg='#ffffff', side='#14184f', onSide='#f4f4f6', panel='#ffffff', ink='#14184f', muted='#5a5e86', line='#d9daea', stage='#2a35c9', onStage='#ffffff', floor='#1a1f66', onFloor='#f4f4f6', wall='#f4f4f6', edge='#c9cbe6', block='#aeb2dd', chimney='#0b0d33', tape='#e4f022', deep='#a9b400', tapeInk='#14184f', red='#d4300f', hero='#ffffff', grid=None, ticks=False,
   text='Stagehands tape the floor to mark where the furniture stands, in neon, so it reads in the dark.',
   sw=[('#2a35c9','Ultramarine','Ground, stage'),('#14184f','Night','Sidebar, text'),('#e4f022','Spike tape','Picked, measured'),('#f4f4f6','White card','Walls'),('#d4300f','Barrier','Does not fit')]),
 card=dict(name='Coloured card', bg='#ffffff', side='#ffb000', onSide='#1d1440', panel='#ffffff', ink='#1d1440', muted='#665e85', line='#e4e0ee', stage='#ff97b4', onStage='#1d1440', floor='#fff8ec', onFloor='#1d1440', wall='#2373bd', edge='#1d1440', block='#4aa3ee', chimney='#1d1440', tape='#4a1fb8', deep='#2c0f7a', tapeInk='#ffffff', red='#d0141e', hero='#1d1440', grid=None, ticks=False,
   text='A model cut from coloured card, one colour for each part, so a glance tells them apart.',
   sw=[('#ffb000','Marigold','Sidebar, ground'),('#ff97b4','Pink','Stage'),('#2373bd','Blue','Walls'),('#4a1fb8','Violet tape','Picked, measured'),('#d0141e','Barrier','Does not fit')]))
def tapebg(t): # a strip of the tape as a CSS background, with its ticks where it measures
    return f'background: {f"repeating-linear-gradient(90deg, {t["tapeInk"]} 0 1.5px, transparent 1.5px 10px) 0 100% / 100% 5px no-repeat, " if t["ticks"] else ""}{t["tape"]}; color: {t["tapeInk"]}; font-weight: 600; {RAG}'
def barrier(t, size, pad): # barrier tape: striped ends, the words on plain red
    e = f'repeating-linear-gradient(-45deg, {t["red"]} 0 7px, #ffffff 7px 14px)'
    return f'background: {e} 0 0 / 28px 100% no-repeat, {e} 100% 0 / 28px 100% no-repeat, {t["red"]}; color: #ffffff; font-weight: 700; font-size: {size}px; padding: {pad}px 42px; box-shadow: inset 0 0 0 2px {t["red"]}'
def plan(t):
    f = FM; k = 130; vb = (-1030, -5900, 8060, 6800)
    s = f'<defs><pattern id="bar" width="150" height="150" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="150" height="150" fill="#ffffff"/><rect width="75" height="150" fill="{t["red"]}"/></pattern></defs>'
    s += f'<polygon points="{pts(FOOT)}" fill="{t["floor"]}"/>'
    if t['grid']:
        for major in (0, 1):
            s += f'<path d="{"".join(f"M{x} -5900v6800" for x in range(-1000, 7031, 500) if (x % 1000 == 0) == bool(major))}{"".join(f"M-1030 {y}h8060" for y in range(-5500, 901, 500) if (y % 1000 == 0) == bool(major))}" stroke="{t["grid"]}" stroke-width="{16 if major else 7}" fill="none"/>'
    s += ''.join(f'<rect x="{a}" y="{-d}" width="{c-a}" height="{d-b}" fill="{t["wall"]}"/>' for a, b, c, d in [(-k,-k,3600,0),(4500,-k,6000+k,0),(6000,-k,6000+k,3000+k),(3500,3000,6000+k,3000+k),(3500,3000,3500+k,5000+k),(3000,5000,3500+k,5000+k),(-k,5000,1800,5000+k),(-k,-k,0,5000+k)])
    s += f'<path d="{LEAVES}" fill="none" stroke="{t["edge"]}" stroke-width="16"/>'
    s += ''.join(f'<rect x="400" y="{-3600-200*(i+1)}" width="1000" height="200" fill="#ffffff" stroke="{t["ink"]}" stroke-width="10"/>' for i in range(6))
    s += f'<rect x="1900" y="-2900" width="700" height="500" fill="{t["block"]}"/><rect x="2000" y="-2400" width="500" height="400" fill="{t["chimney"]}"/>'
    s += f'<rect x="1800" y="-4550" width="450" height="450" fill="{t["tape"]}" fill-opacity=".8"/>'
    for (x0, y0, x1, y1), w, o in ((SIDE, 85, 65), (ARM, 110, 90)):
        h = w/2; r = lambda x, y, a, e: f'<rect x="{x}" y="{-y-e}" width="{a}" height="{e}" fill="url(#bar)" stroke="{t["red"]}" stroke-width="10"/>'
        s += r(x0-h-o,y1-h,x1-x0+w+o,w)+r(x1-h,y0-h,w,y1-y0+w+o)+r(x0-h,y0-h,x1-x0+w+o,w)+r(x0-h,y0-h-o,w,y1-y0+w+o)
    for lab, a, b, c, up in DIST:
        L = b-a; w = 220; tk = ''.join(f'M{i} {w/2}v-42' for i in range(100, L, 100))
        s += f'<g transform="{f"translate({c} {-a}) rotate(-90)" if up else f"translate({a} {-c})"}"><rect y="{-w/2}" width="{L}" height="{w}" fill="{t["tape"]}"/>' + (f'<path d="{tk}" stroke="{t["tapeInk"]}" stroke-width="12"/>' if t['ticks'] else '') + f'<text x="{L/2}" y="{-20 if t["ticks"] else 0}" dy=".35em" text-anchor="middle" font-family="{f}" font-weight="700" font-size="152" fill="{t["tapeInk"]}">{lab}</text></g>'
    def lab(ls, ink, off, step, fs, halo): # on the mat a label clears the grid behind it
        g = sizes(ls, ink, f, off, step, fs, 600)
        return g.replace('<g ', f'<g stroke="{halo}" stroke-width="60" stroke-linejoin="round" paint-order="stroke" ', 1) if t['grid'] else g
    s += lab(SIZES, t['onStage'], 285, 190, 146, t['stage']) + lab(INNER, t['onFloor'], 125, 0, 130, t['floor'])
    halo = f' stroke="{t["floor"]}" stroke-width="60" stroke-linejoin="round" paint-order="stroke"' if t['grid'] else ''
    s += f'<text x="4100" y="-1050" dy=".35em" text-anchor="middle" font-family="{f}" font-size="150" font-weight="600" fill="{t["onFloor"]}"{halo}>Armchair</text>'
    return f'<svg role="img" aria-label="Plan of the Living room with its Furnishing Summer seating" viewBox="{" ".join(map(str, vb))}" style="display: block; width: 100%; height: auto">{s}</svg>'
def room(k):
    t = W[k]
    return page(t, dict(font=FM, mark=tapemark(36, t['tape'], t['deep']), active=tapebg(t), switch='gap: 2px', on=tapebg(t), off='', stage=f'background: {t["stage"]}', foot=t['onStage'], plan=plan(t),
        verdict=f'<div style="display: flex; flex-direction: column; gap: 14px"><strong style="{barrier(t, 18, 9)}; text-align: center">Does not fit</strong>{CONF}</div>'))
def board(k):
    t = W[k]; fam = font('Familjen', wght=700)
    sws = ''.join(sw(c, n, u, '#ffffff' if cr(c, '#ffffff') >= 4.5 else t['ink'], f'flex: {2 if i == 0 else 1.25} 1 0') for i, (c, n, u) in enumerate(t['sw']))
    return f'''<div style="width: 1280px; height: 1060px; box-sizing: border-box; background: {t["bg"]}; color: {t["ink"]}; font: 17px/1.45 {FM}; display: flex; flex-direction: column">
<div style="position: relative; width: 1280px; height: 760px; background: {t["sw"][0][0]}; color: {t["hero"]}"><img src="{BLOB[k]}" alt="A model of the Living room. Tape outlines an armchair and a side table that fit, red and white barrier tape an outline the open door runs into." style="position: absolute; inset: 0; width: 1280px; height: 760px; object-fit: cover">
<h1 style="position: absolute; left: 64px; top: 64px; margin: 0; display: flex; flex-direction: column; gap: 32px">{tapemark(148, t["tape"], t["deep"])}{word(fam, "DryFit", t["hero"], "width: 372px; height: auto", -8)}</h1>
<p style="position: absolute; left: 64px; bottom: 56px; margin: 0; width: 330px; font-size: 21px; line-height: 1.4; font-weight: 500{"; box-shadow: 0 0 0 14px " + t["stage"] + "; background: " + t["stage"] if t["grid"] else ""}">{t["text"]}</p></div>
<div style="height: 160px; display: flex">{sws}</div>
<div style="flex: 1; display: flex; align-items: center; gap: 28px; padding: 0 64px; background: {t["side"]}; color: {t["onSide"]}">{tapemark(64, t["tape"], t["deep"])}{tapemark(32, t["tape"], t["deep"])}{tapemark(16, t["tape"], t["deep"])}<span style="{tapebg(t)} padding: 11px 22px 13px; font-size: 20px; margin-left: auto">Side table, 0.45 from the wall</span><span style="{barrier(t, 20, 11)}">Armchair blocks door 1</span></div>
</div>'''
if __name__ == '__main__':
    p = f'{OUT}/project/canvas.json'; idx = json.load(open(p))
    idx['pages'] = [dict(id='directions', name='Directions'), dict(id='colour', name='Round two')]; idx['launch'] = dict(view='canvas', page='colour')
    for i, (k, t) in enumerate(W.items()):
        x = i*1360; K = k.capitalize()
        idx['notes'][f'c{i}'] = dict(x=x, y=-240, text=t['name'], kind='title1', maxW=1280, page='colour')
        for file, title, body, y, h, extra in ((f'{K}Board', f'{t["name"]}: identity', board(k), 0, 1060, {}), (f'{K}Room', f'{t["name"]}: Room page', room(k), 1140, 800, {'expand': 'fill'})):
            open(f'{OUT}/project/{file}.dc.html', 'w').write(doc(title, 'm', body, 1280, h)); idx['boards'][f'{file}.dc.html'] = dict(x=x, y=y, w=1280, h=h, title=title, page='colour', **extra); idx['order'].append(f'{file}.dc.html')
        pairs = [('ink','bg'),('muted','bg'),('onSide','side'),('onStage','stage'),('onFloor','floor'),('tapeInk','tape')]
        low = [(a, b, round(cr(t[a], t[b]), 2)) for a, b in pairs if cr(t[a], t[b]) < 4.5] + ([('red', round(cr(t['red'], '#ffffff'), 2))] if cr(t['red'], '#ffffff') < 4.5 else [])
        assert not [c for c, _, _ in t['sw'] if max(cr(c, '#ffffff') if cr(c, '#ffffff') >= 4.5 else 0, cr(c, t['ink'])) < 4.5], k
        print(k, 'contrast', low or 'all at least 4.5', '| swatches', [round(max(cr(c, '#ffffff'), cr(c, t['ink'])), 1) for c, _, _ in t['sw']])
    x = 3*1360
    idx['notes']['c3'] = dict(x=x, y=-240, text='Folding ruler', kind='title1', maxW=1280, page='colour')
    for file, title, body, y, h, extra in (('RulerBoard', 'Folding ruler: identity, round two', folding.board('/_blob/88e57d6840b784868d6b9de4d6c92bb6', barrier, 'yellow'), 0, 1060, {}), ('RulerRoom', 'Folding ruler: Room page, round two', folding.room(barrier, 'yellow'), 1140, 800, {'expand': 'fill'}), ('RulerFigures', 'Folding ruler: empty pages', folding.figures(), 2020, 440, {})):
        open(f'{OUT}/project/{file}.dc.html', 'w').write(doc(title, 'r', body, 1280, h)); idx['boards'][f'{file}.dc.html'] = dict(x=x, y=y, w=1280, h=h, title=title, page='colour', **extra); idx['order'].append(f'{file}.dc.html')
    # the picked direction: its animation, and the ruler on yellow's rival ground
    idx['pages'].append(dict(id='ruler', name='Folding ruler')); idx['launch']['page'] = 'ruler'
    idx['notes'] |= {'m0': dict(x=0, y=-240, text='It moves', kind='title1', maxW=1280, page='ruler'), 'm1': dict(x=1360, y=-240, text='On the cutting mat', kind='title1', maxW=1280, page='ruler')}
    open(f'{OUT}/project/RulerMotion.dc.html', 'w').write(motion.file())
    idx['boards']['RulerMotion.dc.html'] = dict(x=0, y=0, w=1280, h=860, title='Folding ruler: animation', page='ruler', expand='fill', is_interactive=True); idx['order'].append('RulerMotion.dc.html')
    for file, title, body, y, h, extra in (('RulerMatBoard', 'Folding ruler on the mat: identity', folding.board('/_blob/da57cb649ae05e0c5df0f1c321fe2fe8', barrier, 'mat'), 0, 1060, {}), ('RulerMatRoom', 'Folding ruler on the mat: Room page', folding.room(barrier, 'mat'), 1140, 800, {'expand': 'fill'})):
        open(f'{OUT}/project/{file}.dc.html', 'w').write(doc(title, 'r', body, 1280, h)); idx['boards'][f'{file}.dc.html'] = dict(x=1360, y=y, w=1280, h=h, title=title, page='ruler', **extra); idx['order'].append(f'{file}.dc.html')
    json.dump(idx, open(p, 'w'), indent=1)
