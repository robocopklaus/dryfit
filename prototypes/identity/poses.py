"""The nine-segment ruler's figures as hinge angles, each checked to close or end where it should."""
import math
A = math.radians
def pts(dirs):
    p = [(0, 0)]
    for d in dirs: p.append((p[-1][0]+math.cos(A(d)), p[-1][1]+math.sin(A(d))))
    return p
# D: three segments up the stem, six round the bow; the third angle makes the bow come down exactly the stem's three
a, b = 5, 35; c = math.degrees(math.asin(1.5-math.sin(A(a))-math.sin(A(b))))
r = math.degrees(math.acos(.75))
DIRS = dict(
  folded=[0, 180, 0, 180, 0, 180, 0, 180, 0], straight=[0]*9,
  logo=[90]*3+[-a, -b, -c, -180+c, -180+b, -180+a],
  room=[0, 90, 180, 90, 180, 180, -90, -90, 0],
  house=[90, r, r, -r, -r, -90, 180, 180, 180],
  stair=[0, 90, 0, 90, 0, 90, 0, 90, 0],
  chair=[-90, 90, 180, 180, 98, 98, -82, -82, -90],
  knot=[215, 345, 130, 345, 215, 140, 285, 205, 75])
if __name__ == '__main__':
    for k, d in DIRS.items():
        p = pts(d); print(k, 'end', tuple(round(v, 3) for v in p[-1]), 'size', round(max(x for x, _ in p)-min(x for x, _ in p), 2), round(max(y for _, y in p)-min(y for _, y in p), 2))
