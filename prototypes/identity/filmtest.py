"""Writes film.html, a sheet of the animation's frames: its own script and markup under a few lines standing in for the editor's runtime."""
import re, motion
h = motion.file(); mark = re.search(r'</helmet>(.*?)</x-dc>', h, re.S).group(1); js = re.search(r'data-props=.*?>(.*?)</script>', h, re.S).group(1)
open('film.html', 'w').write('''<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap"><style>body{margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;background:#888}.f{width:480px;height:323px;overflow:hidden;position:relative}.f>div{width:1280px;height:860px;transform:scale(.375);transform-origin:0 0;min-height:0!important}</style><script>
class DCLogic{props={};setState(s){Object.assign(this.state,s)}forceUpdate(){}}
''' + js.replace('class Component', 'window.C = class Component') + '''
const M = ''' + __import__('json').dumps(mark) + ''';
const fill = (s, v) => s.replace(/<sc-for[^>]*>([^]*?)<\\/sc-for>/, (_, b) => v.figures.map(f => b.replace('{{ f.name }}', f.name)).join('')).replace(/\\{\\{ (\\w+) \\}\\}/g, (_, k) => { if (!(k in v)) throw new Error('no value ' + k); return v[k]; }).replace(/id="(mat|stripe|reveal)"/g, (_, x) => `id="${x}${n}"`).replace(/#(mat|stripe|reveal)\\)/g, (_, x) => `#${x}${n})`);
let n = 0; const add = v => { n++; const e = document.createElement('div'); e.className = 'f'; e.innerHTML = fill(M, v); document.body.append(e); };
addEventListener('load', () => { const c = new C(); c.film = { t: 0, next: 0 }; c.word = 0; let i = 0; const T = [.1, .95, 1.3, 1.95, 2.6, 3.1, 4.3, 5.2, 6.4, 7.8, 9.2, 9.7, 10.79];
  for (let s = 0; s < 1090 && i < T.length; s++) { c.advance(.01); if (c.film ? c.film.t >= T[i] : true) { add(c.renderVals()); i++; } }
  c.film = null; for (const k of ['house', 'stair', 'chair', 'knot', 'folded']) { c.logo = false; c.start(k, 1.5); while (c.advance(.01)); if (k === 'chair') c.state.mat = true; add(c.renderVals()); } c.logo = true; c.start('logo', 1.5); let g = 0; while (c.advance(.01) && g++ < 999); add(c.renderVals()); document.title = 'frames ' + n; });
</script><body></body>''')
