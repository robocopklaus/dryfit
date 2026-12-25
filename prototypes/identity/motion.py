"""The ruler's animation as one artboard; colours.py writes it."""
import json
from boards import *
from poses import DIRS
Y, K, R = '#f6c700', '#1d2124', '#c4201d'
def segment(i):
    tk = ''.join(f'M{k*10} 16v{-13 if k % 5 == 0 else -7.5}' for k in range(1, 10))
    return (f'<g transform="{{{{ s{i} }}}}"><rect x="{{{{ wn }}}}" y="{{{{ wn }}}}" width="{{{{ wl }}}}" height="{{{{ wh }}}}" rx="{{{{ w }}}}" fill="#ffffff" stroke="{K}" stroke-width="3"/><path transform="{{{{ tickT }}}}" d="{tk}" stroke="{K}" stroke-width="1.8" fill="none"/>'
        f'<text x="50" y="-1.5" text-anchor="middle" font-family="{FR}" font-weight="600" font-size="13" fill="{R if i % 2 else K}">{i*20+10}</text><circle r="4" fill="#b98a3c"/><circle cx="100" r="4" fill="#b98a3c"/></g>')
def body():
    d, (x0, y0, x1, y1) = outline(font('Barlow-SemiBold'), 'ryFit', -6); sc = 240/700
    segs = ''.join(segment(i) for i in (1, 3, 5, 7, 0, 2, 4, 6, 8))  # every other segment lies under its neighbours
    btn = 'height: 44px; padding: 0 16px; border: 2px solid {{ ink }}; border-radius: 22px; font: 600 16px/1 ' + FR.replace('"', "'") + '; cursor: pointer;'
    return f'''<div style="height: 100vh; min-height: 460px; box-sizing: border-box; display: flex; flex-direction: column; background: {{{{ back }}}}; color: {{{{ ink }}}}; font: 17px/1.4 {FR}">
<svg role="img" aria-label="A folding ruler opens, lays out a room and folds into the D of DryFit" viewBox="0 0 1280 700" style="display: block; width: 100%; height: 0; flex: 1 1 0; min-height: 0">
<defs><pattern id="stripe" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#ffffff"/><rect width="6" height="12" fill="{R}"/></pattern>
<clipPath id="reveal"><rect x="0" y="100" width="{{{{ wordW }}}}" height="600"/></clipPath></defs>
<g transform="{{{{ roomT }}}}" opacity="{{{{ roomO }}}}">
<g transform="{{{{ chairT }}}}" opacity="{{{{ chairO }}}}"><rect x="-31" y="-31" width="62" height="62" rx="5" fill="#ffffff" stroke="{K}" stroke-width="2.4"/><path d="M-31 -17H31M-19 -17V31M19 -17V31" stroke="{K}" stroke-width="2.4" fill="none"/><rect x="-36" y="-36" width="72" height="72" fill="none" stroke="url(#stripe)" stroke-width="8" opacity="{{{{ barO }}}}"/></g>
<g transform="{{{{ leafT }}}}"><rect x="0" y="-3" width="68" height="6" fill="#ffffff" stroke="{K}" stroke-width="2.2"/></g></g>
{segs}
<g clip-path="url(#reveal)"><path transform="translate(414 429) scale({sc:.4f})" d="{d}" fill="{{{{ ink }}}}"/></g>
</svg>
<div style="flex: none; height: 52px; display: flex; justify-content: center; align-items: center"><span style="opacity: {{{{ barO }}}}; background: {R}; color: #ffffff; font-weight: 700; font-size: 20px; padding: 10px 24px">Armchair blocks door 1</span></div>
<div style="flex: none; display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; padding: 12px 20px 76px">
<button onClick="{{{{ play }}}}" style="{btn} background: {{{{ ink }}}}; color: {{{{ ground }}}}">Play from the start</button>
<sc-for list="{{{{ figures }}}}" as="f" hint-placeholder-count="6"><button onClick="{{{{ f.pick }}}}" style="{btn} background: {{{{ ground }}}}; color: {{{{ ink }}}}">{{{{ f.name }}}}</button></sc-for>
<button onClick="{{{{ swap }}}}" style="{btn} background: {{{{ ground }}}}; color: {{{{ ink }}}}">{{{{ swapName }}}}</button>
</div></div>'''
def script():
    dirs = json.dumps({k: [round(x, 3) for x in v] for k, v in DIRS.items()})
    return '''
const DIRS = ''' + dirs + ''';
// size of a segment in px, and the middle of the figure on the stage
const PLACE = { folded: [230, 640, 350], straight: [122, 640, 350], logo: [68, 307, 309], room: [180, 640, 350], house: [170, 640, 350], stair: [105, 640, 350], chair: [165, 640, 350], knot: [185, 640, 350] };
const turn = a => { const t = ((a % 360) + 540) % 360 - 180; return t === -180 ? 180 : t; };
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
// a hinge runs a little past its stop and clicks back
const click = x => { const p = clamp(x) - 1; return 1 + 1.9 * p * p * p + .9 * p * p; };
const joints = c => { const p = [[0, 0]]; let a = c.root; const d = []; for (let i = 0; i < 9; i++) { if (i) a += c.h[i - 1]; d.push(a); const r = a * Math.PI / 180, q = p[i]; p.push([q[0] + Math.cos(r), q[1] + Math.sin(r)]); } return { p, d }; };
const mean = p => [0, 1].map(k => p.reduce((s, q) => s + q[k], 0) / p.length);
const figure = name => {
  const dirs = DIRS[name], c = { root: dirs[0], h: dirs.slice(1).map((d, i) => { const t = turn(d - dirs[i]); return t === 180 && i % 2 ? -180 : t; }) };
  const { p } = joints(c), m = mean(p), mid = [0, 1].map(k => (Math.min(...p.map(q => q[k])) + Math.max(...p.map(q => q[k]))) / 2);
  const [u, x, y] = PLACE[name], w = name === 'logo' ? 26 : 16; // broader in the logo, as broad as the letters' stems
  return { ...c, u, x, y, w, ox: mid[0] - m[0], oy: mid[1] - m[1] };
};
// the value of a track of [second, value] keys, eased from key to key
const at = (keys, t) => { let i = keys.findIndex(k => k[0] > t); if (i < 0) return keys[keys.length - 1][1]; if (i === 0) return keys[0][1]; const [a, v] = keys[i - 1], [b, w] = keys[i]; return v + (w - v) * smooth((t - a) / (b - a)); };
const FILM = [['folded', 0, 0], ['straight', .5, 1.4], ['room', 2.1, 1.6], ['logo', 8.6, 1.6]], END = 10.8;
const TRACKS = {
  roomO: [[3.6, 0], [3.9, 1], [8.3, 1], [8.6, 0]], chairO: [[3.9, 0], [4.2, 1]],
  chairX: [[5.9, 143], [6.3, 143], [6.9, 51]], chairY: [[5.9, 69], [6.4, 151]],
  leaf: [[4.4, 0], [4.7, 34], [4.8, 29], [4.95, 34], [6.7, 34], [7.3, 90]], bar: [[4.68, 0], [4.76, 1], [5.7, 1], [5.9, 0]], word: [[10, 0], [10.7, 1]]
};
class Component extends DCLogic {
  state = { mat: false };
  cur = figure('logo'); word = 1; film = null; tween = null;
  still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  componentDidMount() { if (!this.still()) this.play(); }
  componentWillUnmount() { cancelAnimationFrame(this.raf); }
  start(name, dur) { const to = figure(name); this.tween = { from: this.cur, to, t: 0, dur, dip: Math.max(0, Math.min(this.cur.u, to.u) - 78) * .6 }; }
  run() { cancelAnimationFrame(this.raf); this.last = null; const step = now => { const dt = this.last === null ? 0 : Math.min(.05, (now - this.last) / 1000); this.last = now; if (this.advance(dt)) this.raf = requestAnimationFrame(step); this.forceUpdate(); }; this.raf = requestAnimationFrame(step); }
  play = () => { if (this.still()) return this.show('logo'); this.film = { t: 0, next: 0 }; this.tween = null; this.word = 0; this.run(); };
  show = name => {
    this.film = null;
    if (this.still()) { this.tween = null; this.cur = figure(name); this.word = name === 'logo' ? 1 : 0; this.forceUpdate(); return; }
    this.logo = name === 'logo'; this.start(name, 1.5); this.run();
  };
  advance(dt) {
    const f = this.film;
    if (f) {
      f.t += dt;
      while (f.next < FILM.length && f.t >= FILM[f.next][1]) { const [name, , dur] = FILM[f.next++]; if (dur) this.start(name, dur); else this.cur = figure(name); }
      this.word = at(TRACKS.word, f.t);
    } else this.word = clamp(this.word + (this.logo && this.tween === null ? dt / .6 : this.logo ? 0 : -dt / .2));
    const w = this.tween;
    if (w) {
      w.t += dt; const q = clamp(w.t / w.dur), e = smooth(q), a = w.from, b = w.to, mix = k => a[k] + (b[k] - a[k]) * e;
      this.cur = { root: a.root + turn(b.root - a.root) * e, h: a.h.map((v, i) => v + (b.h[i] - v) * click(q * 1.5 - .5 * i / 7)), u: a.u + (b.u - a.u) * smooth(clamp(b.u < a.u ? q * 2.6 : q * 2 - 1)) - (w.dip || 0) * Math.sin(Math.PI * q) ** 2, w: mix('w'), x: mix('x'), y: mix('y'), ox: mix('ox'), oy: mix('oy') };
      if (q === 1) { this.cur = b; this.tween = null; }
    }
    if (f && f.t >= END) this.film = null;
    return Boolean(this.film || this.tween || (this.logo && this.word < 1) || (!this.logo && !f && this.word > 0));
  }
  renderVals() {
    const c = this.cur, { p, d } = joints(c), m = mean(p), out = {}, t = this.film ? this.film.t : -1, on = t >= 0, v = k => at(TRACKS[k], t);
    for (let i = 0; i < 9; i++) out['s' + i] = `translate(${(c.x + (p[i][0] - m[0] - c.ox) * c.u).toFixed(2)} ${(c.y - (p[i][1] - m[1] - c.oy) * c.u).toFixed(2)}) rotate(${(-d[i]).toFixed(2)}) scale(${(c.u / 100).toFixed(4)})`;
    const k = PLACE.room[0] / 100;
    return { ...out, w: c.w, wn: -c.w, wl: 100 + 2 * c.w, wh: 2 * c.w, tickT: `translate(0 ${(c.w - 16).toFixed(2)})`, back: this.state.mat ? 'linear-gradient(#5f9f86 2px, transparent 2px) 0 0 / 80px 80px, linear-gradient(90deg, #5f9f86 2px, transparent 2px) 0 0 / 80px 80px, linear-gradient(#5f9f8699 1px, transparent 1px) 0 40px / 80px 80px, linear-gradient(90deg, #5f9f8699 1px, transparent 1px) 40px 0 / 80px 80px, #0f6b55' : '#f6c700', ground: this.state.mat ? '#0f6b55' : '#f6c700', ink: this.state.mat ? '#ffffff' : '#1d2124',
      roomT: `translate(${640 - 150 * k} ${350 + 100 * k}) scale(${k})`, roomO: on ? v('roomO') : 0, chairO: on ? v('chairO') : 0, barO: on ? v('bar') : 0,
      chairT: on ? `translate(${v('chairX').toFixed(2)} ${(-v('chairY')).toFixed(2)})` : 'translate(51 -151)', leafT: `translate(184 0) rotate(${(180 + (on ? v('leaf') : 90)).toFixed(2)})`,
      wordW: 400 + 820 * clamp(this.word), play: this.play, swap: () => this.setState({ mat: !this.state.mat }), swapName: this.state.mat ? 'On yellow' : 'On the cutting mat',
      figures: [['logo', 'Logo'], ['room', 'Room'], ['house', 'House'], ['stair', 'Stair'], ['chair', 'Chair'], ['knot', 'Tangle'], ['folded', 'Folded']].map(([id, name]) => ({ name, pick: () => this.show(id) })) };
  }
}
'''
def file():
    h = doc('Folding ruler: animation', 'r', body(), 1280, 860); i = h.index("'>\nclass Component")+3; j = h.index('</script>\n</body>')
    return h[:i] + script() + h[j:]
