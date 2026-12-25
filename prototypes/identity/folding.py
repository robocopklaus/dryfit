"""The folding ruler's part of the second round; colours.py writes it."""
from boards import *
Y, K, P, R = '#f6c700', '#1d2124', '#ffffff', '#c4201d'
T = dict(bg='#ffffff', side=K, onSide='#f1f3f4', panel='#ffffff', ink=K, muted='#565d62', line='#d3d7d9', red=R)
GROUND = dict(
 yellow=dict(stage=Y, on=K, floor='#ffffff', onFloor='#565d62', strong=K, grid=None, side=K, text='A folding ruler lays out the room. It is the wall and the measure of it, and it opens where a door is.',
   sw=((Y,'Ruler yellow','Ground, stage, measures',K,2),(K,'Print','Text, sidebar','#ffffff',1.25),(P,'White','Walls, floors',K,1.25),('#d3d7d9','Zinc','Fixtures',K,1.25),(R,'Barrier','Does not fit','#ffffff',1.25))),
 mat=dict(stage='#0f6b55', on='#ffffff', floor='#137259', onFloor='#ffffff', strong='#ffffff', grid='#5f9f86', side='#0a4a3b', text='On the cutting mat the white ruler is the brightest thing in the room, and yellow is left for what it measures.',
   sw=(('#0f6b55','Mat','Ground, stage','#ffffff',2),('#0a4a3b','Mat, shaded','Sidebar','#ffffff',1.25),(P,'White','Walls',K,1.25),(Y,'Ruler yellow','Picked, measured',K,1.25),(R,'Barrier','Does not fit','#ffffff',1.25))))
CHIP = f'background: repeating-linear-gradient(90deg, {K} 0 1.5px, transparent 1.5px 10px) 50% 100% / calc(100% - 26px) 5px no-repeat, {Y}; color: {K}; font-weight: 600; border-radius: 99px'
def strip(x0, y0, x1, y1, label, w=300, fill=P, fs=150, cap=True, side=1):
    """A length of ruler laid from one point to the other, ticked each 100 mm on one side and printed with the length."""
    L = math.hypot(x1-x0, y1-y0); a = math.degrees(math.atan2(y1-y0, x1-x0)); o = w/2 if cap else 0; h = w/2*side
    tk = ''.join(f'M{i} {h}v{-side*(88 if i % 500 == 0 and not abs(i-L/2) < 280 else 46)}' for i in range(0 if cap else 100, int(L)+(1 if cap else 0), 100))
    flip = 'rotate(180) ' if 90 < a % 360 < 270 else ''
    return (f'<g transform="translate({x0} {y0}) rotate({a:.1f})"><rect x="{-o}" y="{-w/2}" width="{L+2*o}" height="{w}" rx="{o}" fill="{fill}" stroke="{K}" stroke-width="14"/><path d="{tk}" stroke="{K}" stroke-width="11"/>'
        + (f'<circle r="22" fill="#b98a3c"/><circle cx="{L}" r="22" fill="#b98a3c"/>' if cap else '')
        + f'<g transform="translate({L/2} {-side*28}) {flip}"><text dy=".35em" text-anchor="middle" font-family="{FR}" font-weight="600" font-size="{fs}" fill="{K}">{label}</text></g></g>')
def plan(t):
    s = f'<defs><pattern id="bar" width="150" height="150" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="150" height="150" fill="#ffffff"/><rect width="75" height="150" fill="{R}"/></pattern></defs><polygon points="{pts(FOOT)}" fill="{t["floor"]}"/><rect x="3500" y="-3150" width="150" height="150" fill="{t["floor"]}"/>'
    if t['grid']:
        for major in (0, 1):
            s += f'<path d="{"".join(f"M{x} -5650v6300" for x in range(-1000, 7031, 500) if (x % 1000 == 0) == bool(major))}{"".join(f"M-1030 {y}h8060" for y in range(-5500, 601, 500) if (y % 1000 == 0) == bool(major))}" stroke="{t["grid"]}" stroke-width="{16 if major else 7}" fill="none"/>'
    s += f'<path d="{LEAVES}" fill="none" stroke="{t["strong"]}" stroke-width="14"/>'
    s += ''.join(f'<rect x="400" y="{-3600-200*(i+1)}" width="1000" height="200" fill="#f1f3f4" stroke="{K}" stroke-width="10"/>' for i in range(6))
    s += f'<rect x="1900" y="-2900" width="700" height="500" fill="#d3d7d9"/><rect x="2000" y="-2400" width="500" height="400" fill="{K}"/><rect x="1800" y="-4550" width="450" height="450" fill="#fbe48a"/>'
    for (x0, y0, x1, y1), w, o in ((SIDE, 85, 65), (ARM, 110, 90)):
        h = w/2; r = lambda x, y, a, e: f'<rect x="{x}" y="{-y-e}" width="{a}" height="{e}" fill="url(#bar)" stroke="{R}" stroke-width="10"/>'
        s += r(x0-h-o,y1-h,x1-x0+w+o,w)+r(x1-h,y0-h,w,y1-y0+w+o)+r(x0-h,y0-h,x1-x0+w+o,w)+r(x0-h,y0-h-o,w,y1-y0+w+o)
    for lab, a, b, c, up in DIST: s += strip(c, -a, c, -b, lab, 230, Y, 150, False) if up else strip(a, -c, b, -c, lab, 230, Y, 150, False)
    # the walls, their ticks on the Room's side; a side drawn against its reading direction has them at the top
    g = 150
    s += strip(4650, g, 6000+g, g, '1.50', side=-1) + strip(3500+g, -3000-g, 6000+g, -3000-g, '2.50') + strip(-g, -5000-g, 1650, -5000-g, '≈ 1.80')
    s += strip(6000+g, g, 6000+g, -3000-g, '3.00', side=-1) + strip(3500+g, -3000-g, 3500+g, -5000-g, '2.00', side=-1) + strip(-g, g, -g, -5000-g, '5.00') + strip(-g, g, 3450, g, '3.60', side=-1) + strip(3150, -5000-g, 3500+g, -5000-g, '≈ 0.50', fs=118)
    halo = lambda g, c: g.replace('<g ', f'<g stroke="{c}" stroke-width="60" stroke-linejoin="round" paint-order="stroke" ', 1) if t['grid'] else g
    s += halo(sizes([('0.90',4050,0,0,1),('6.00',3000,0,0,2),('≈ 1.20',2400,5000,0,-1),('3.50',1750,5000,0,-2)], t['on'], FR, 170, 300, 156, 600), t['stage']) + halo(sizes(INNER, t['onFloor'], FR, 125, 0, 138), t['floor'])
    s += halo(f'<g ><text x="4100" y="-1050" dy=".35em" text-anchor="middle" font-family="{FR}" font-size="165" font-weight="600" fill="{t["strong"]}">Armchair</text></g>', t['floor'])
    return f'<svg role="img" aria-label="Plan of the Living room with its Furnishing Summer seating, its walls a folding ruler" viewBox="-1030 -5650 8060 6300" style="display: block; width: 100%; height: auto">{s}</svg>'
def room(barrier, ground):
    t = GROUND[ground]
    return page({**T, 'side': t['side']}, dict(font=FR, mark=rulermark(38, Y, K, False), active=CHIP, switch='gap: 2px', on=CHIP, off='', stage=f'background: {t["stage"]}', foot=t['on'], plan=plan(t),
        verdict=f'<div style="display: flex; flex-direction: column; gap: 14px"><strong style="{barrier(T, 19, 9)}; text-align: center">Does not fit</strong>{CONF}</div>'))
def board(img, barrier, ground):
    t = GROUND[ground]
    bar = font('Barlow-SemiBold')
    sws = ''.join(sw(c, n, u, fg, f'flex: {f} 1 0') for c, n, u, fg, f in t['sw'])
    return f'''<div style="width: 1280px; height: 1060px; box-sizing: border-box; background: #ffffff; color: {K}; font: 17px/1.45 {FR}; display: flex; flex-direction: column">
<div style="position: relative; width: 1280px; height: 760px; background: {t["stage"]}; color: {t["on"]}"><img src="{img}" alt="A folding ruler laid out as the walls of the Living room, open where its doors are. Tape outlines an armchair and a side table that fit, barrier tape an outline the open door runs into." style="position: absolute; inset: 0; width: 1280px; height: 760px; object-fit: cover">
<h1 style="position: absolute; left: 64px; top: 56px; margin: 0; display: flex; flex-direction: column; gap: 28px">{rulermark(176, P, K, True, "margin-left: -8px")}{word(bar, "DryFit", t["on"], "width: 372px; height: auto", -6)}</h1>
<p style="position: absolute; left: 64px; bottom: 56px; margin: 0; width: 330px; font-size: 22px; line-height: 1.35; font-weight: 500; background: {t["stage"] if t["grid"] else "none"}; box-shadow: 0 0 0 {14 if t["grid"] else 0}px {t["stage"]}">{t["text"]}</p></div>
<div style="height: 160px; display: flex">{sws}</div>
<div style="flex: 1; display: flex; align-items: center; gap: 28px; padding: 0 64px; background: {t["side"]}">{rulermark(76, Y, K)}{rulermark(36, Y, K, False)}{rulermark(18, Y, K, False)}<span style="{CHIP}; padding: 10px 26px 13px; font-size: 20px; margin-left: auto">Side table, 0.45 from the wall</span><span style="{barrier(T, 20, 11)}">Armchair blocks door 1</span></div>
</div>'''
FIG = [('There are no Homes yet.', 'house', [[(14,92),(14,46),(50,14),(86,46),(86,92),(14,92)]]),
       ('This Home has no Storeys yet.', 'stair', [[(8,90),(8,66),(34,66),(34,42),(60,42),(60,18),(92,18)]]),
       ('This Storey has no Rooms yet.', 'room with an open door', [[(60,90),(92,90),(92,48),(56,48),(56,14),(10,14),(10,90),(36,90)]]),
       ('Page not found', 'tangle', [[(8,60),(72,12),(38,92),(24,18),(92,56),(16,84),(90,86)]])]
def figures():
    out = ''
    for msg, name, chains in FIG:
        g = ''
        for c in chains:
            seg = list(zip(c, c[1:])); order = [i for i in range(len(seg)) if i % 2] + [i for i in range(len(seg)) if not i % 2]
            g += ''.join(rule(*seg[i][0], *seg[i][1], 11, P, K, 1.5, max(2, round((math.hypot(seg[i][1][0]-seg[i][0][0], seg[i][1][1]-seg[i][0][1])-11)/4.6))) for i in sorted(order, key=lambda i: i % 2)) + f'<circle cx="{c[-1][0]}" cy="{c[-1][1]}" r="1.65" fill="{K}"/>'
        out += f'<div style="flex: 1 1 0; display: flex; flex-direction: column; align-items: center; gap: 28px"><svg role="img" aria-label="A folding ruler bent into a {name}" viewBox="0 4 100 98" style="display: block; width: 230px; height: 226px">{g}</svg><p style="margin: 0; font-size: 20px; font-weight: 600; text-align: center">{msg}</p></div>'
    return f'<div style="width: 1280px; height: 440px; box-sizing: border-box; padding: 0 40px; background: {Y}; color: {K}; font: 20px/1.3 {FR}; display: flex; align-items: center; gap: 20px">{out}</div>'
