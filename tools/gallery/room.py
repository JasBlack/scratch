import os; HERE = os.path.dirname(os.path.abspath(__file__)) + "/"
# the gallery, built in three's axes (x right, y up, z towards you) and turned over to Blender's at the end
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
from math import pi, sin, cos
G = HERE
X, D, H, T = 5.9, 9.6, 4.8, .32           # half width, depth, height to the slab, wall thickness
BEAM = [2.4, 4.8, 7.2]; BW, BD = .30, .45 # beams across
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
C = {'wall': (.77, .765, .75), 'concrete': (.30, .295, .285), 'floor': (.17, .17, .167), 'glass': (.8, .85, .85), 'black': (.025, .025, .027), 'zinc': (.52, .53, .54), 'door': (.20, .215, .22), 'oak': (.50, .34, .18), 'red': (.55, .025, .02), 'white': (.78, .78, .76), 'green': (.02, .30, .12), 'back': (.74, .735, .72), 'gap': (.02, .02, .02), 'opal': (.9, .9, .9), 'leg': (.025, .025, .027)}
M, B = {}, {}
for n, c in C.items():
    m = bpy.data.materials.new(n); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = .8 if n not in ('floor',) else .32; M[n] = m; B[n] = bmesh.new()
for n in ('zinc',): M[n].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .0

def quad(m, pts, smooth=False):
    b = B[m]; f = b.faces.new([b.verts.new(p) for p in pts]); f.smooth = smooth; return f
def box(m, x0, x1, y0, y1, z0, z1, skip='', rot=None, at=None):
    P = lambda x, y, z: Vector((x, y, z))
    F = {'-x': [(x0,y0,z0),(x0,y0,z1),(x0,y1,z1),(x0,y1,z0)], '+x': [(x1,y0,z1),(x1,y0,z0),(x1,y1,z0),(x1,y1,z1)], '-y': [(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)], '+y': [(x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0)], '-z': [(x1,y0,z0),(x0,y0,z0),(x0,y1,z0),(x1,y1,z0)], '+z': [(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]}
    for k, v in F.items():
        if k in skip.split(','): continue
        q = [P(*p) for p in v]
        if rot is not None: a = Vector(at); q = [a + rot @ (p - a) for p in q]
        quad(m, q)
# a flat face made of cells, with holes: u and v are the two directions, all lines shared so it stays one piece for the light map
def grid(m, us, vs, holes, f):
    us, vs = sorted(set(us)), sorted(set(vs)); b = B[m]; V = {}
    def v(i, j):
        if (i, j) not in V: V[i, j] = b.verts.new(f(us[i], vs[j]))
        return V[i, j]
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            cu, cv = (us[i] + us[i+1]) / 2, (vs[j] + vs[j+1]) / 2
            if any(a < cu < c and e < cv < g for a, c, e, g in holes): continue
            b.faces.new([v(i, j), v(i+1, j), v(i+1, j+1), v(i, j+1)])
def tube(m, a, b, r, n=16, caps='', prof=None):
    a, b = Vector(a), Vector(b); d = (b - a); L = d.length; d.normalize(); s = d.orthogonal().normalized(); t = d.cross(s); bm = B[m]; prof = prof or [(0, r), (L, r)]; rings = []
    for z, q in prof: rings.append([bm.verts.new(a + d * z + (s * cos(2*pi*k/n) + t * sin(2*pi*k/n)) * q) for k in range(n)])
    for i in range(len(rings) - 1):
        for k in range(n):
            f = bm.faces.new([rings[i][k], rings[i][(k+1) % n], rings[i+1][(k+1) % n], rings[i+1][k]]); f.smooth = True
    for c, z, q, fl in (('a', *prof[0], 1), ('b', *prof[-1], 0)):
        if c in caps:
            R = [bm.verts.new(a + d * z + (s * cos(2*pi*k/n) + t * sin(2*pi*k/n)) * q) for k in range(n)]
            bm.faces.new(R[::-1] if fl else R)

# ── shell ──
WIN = [(2.80, 4.40), (5.20, 6.80), (7.60, 9.20)]; WY = (1.05, 3.95)         # windows in the left wall (z from, to)
SKY = [(.42, 1.78), (2.92, 4.28), (5.32, 6.68), (7.72, 9.08)]; SX = (-2.4, 2.4); UP = .62  # rooflights
ARCH = (5.15, 6.75, 2.75)                                                   # opening in the right wall: z from, to, height
EX = dict(x=9.6, z0=3.5, z1=8.6, h=3.6)                                     # the room behind it
DOOR = (.9, 3.3, 2.75)
Z0 = -.2
grid('floor', [-X, X], [Z0, D, *ARCH[:2]], [], lambda x, z: (x, 0, z) if True else 0)
for f in B['floor'].faces: pass
quad('floor', [(X, 0, ARCH[1]), (X+T, 0, ARCH[1]), (X+T, 0, ARCH[0]), (X, 0, ARCH[0])])
quad('floor', [(X+T, 0, EX['z1']), (EX['x'], 0, EX['z1']), (EX['x'], 0, EX['z0']), (X+T, 0, EX['z0'])])
grid('wall', [Z0, D] + [z for w in WIN for z in w], [0, H, *WY], [(a, b, *WY) for a, b in WIN], lambda z, y: (-X, y, z))
grid('wall', [Z0, D, *ARCH[:2]], [0, H, ARCH[2]], [(ARCH[0], ARCH[1], 0, ARCH[2])], lambda z, y: (X, y, z))
grid('wall', [-X, X, *DOOR[:2]], [0, H, DOOR[2]], [(DOOR[0], DOOR[1], 0, DOOR[2])], lambda x, y: (x, y, D))
grid('concrete', [-X, X, *SX], [Z0, D] + [z for s in SKY for z in s], [(*SX, a, b) for a, b in SKY], lambda x, z: (x, H, z))
quad('back', [(-X, 0, -.0565), (X, 0, -.0565), (X, H, -.0565), (-X, H, -.0565)])
# the window reveals (inside out boxes, open towards the room)
def well(m, a, b, side, d):   # a hole of size a x b at plane `side`, d deep
    pass
for a, b in WIN:
    y0, y1 = WY; o = -X - T
    quad('wall', [(o, y0, b), (-X, y0, b), (-X, y0, a), (o, y0, a)]); quad('wall', [(o, y1, a), (-X, y1, a), (-X, y1, b), (o, y1, b)])
    quad('wall', [(o, y0, a), (-X, y0, a), (-X, y1, a), (o, y1, a)]); quad('wall', [(-X, y0, b), (o, y0, b), (o, y1, b), (-X, y1, b)])
for a, b in SKY:
    x0, x1 = SX; t = H + UP
    quad('wall', [(x0, H, b), (x0, H, a), (x0, t, a), (x0, t, b)]); quad('wall', [(x1, H, a), (x1, H, b), (x1, t, b), (x1, t, a)])
    quad('wall', [(x0, H, a), (x1, H, a), (x1, t, a), (x0, t, a)]); quad('wall', [(x1, H, b), (x0, H, b), (x0, t, b), (x1, t, b)])
z0, z1, h = ARCH
quad('wall', [(X, 0, z0), (X+T, 0, z0), (X+T, h, z0), (X, h, z0)]); quad('wall', [(X+T, 0, z1), (X, 0, z1), (X, h, z1), (X+T, h, z1)]); quad('wall', [(X, h, z0), (X+T, h, z0), (X+T, h, z1), (X, h, z1)])
e = EX
grid('wall', [e['z0'], e['z1'], z0, z1], [0, e['h'], h], [(z0, z1, 0, h)], lambda z, y: (X+T, y, z))
quad('wall', [(e['x'], 0, e['z0']), (e['x'], 0, e['z1']), (e['x'], e['h'], e['z1']), (e['x'], e['h'], e['z0'])][::-1])
quad('wall', [(X+T, 0, e['z0']), (e['x'], 0, e['z0']), (e['x'], e['h'], e['z0']), (X+T, e['h'], e['z0'])]); quad('wall', [(e['x'], 0, e['z1']), (X+T, 0, e['z1']), (X+T, e['h'], e['z1']), (e['x'], e['h'], e['z1'])])
quad('wall', [(X+T, e['h'], e['z0']), (e['x'], e['h'], e['z0']), (e['x'], e['h'], e['z1']), (X+T, e['h'], e['z1'])])
box('opal', 7.0, 8.9, e['h'] - .05, e['h'] - .01, 5.2, 5.5); box('opal', 7.0, 8.9, e['h'] - .05, e['h'] - .01, 7.0, 7.3)
# beams and the piers under them, corners taken off a little
def cham(m, z, w):
    c = .018; y0, y1 = H - BD, H; a, b = z - w/2, z + w/2
    quad(m, [(-X, y0, a+c), (X, y0, a+c), (X, y0, b-c), (-X, y0, b-c)]); quad(m, [(-X, y0+c, b), (-X, y0, b-c), (X, y0, b-c), (X, y0+c, b)]); quad(m, [(X, y0+c, a), (X, y0, a+c), (-X, y0, a+c), (-X, y0+c, a)])
    quad(m, [(-X, y0+c, b), (X, y0+c, b), (X, y1, b), (-X, y1, b)]); quad(m, [(X, y0+c, a), (-X, y0+c, a), (-X, y1, a), (X, y1, a)])
for z in BEAM:
    cham('concrete', z, BW)
    for s in (-1, 1):
        c = .018; a, b = z - BW/2, z + BW/2; f = X - .20; y1 = H - BD
        P = lambda x, y, zz: (s * x, y, zz)
        for q in ([P(f, 0, b-c), P(f, 0, a+c), P(f, y1, a+c), P(f, y1, b-c)], [P(f+c, 0, b), P(f, 0, b-c), P(f, y1, b-c), P(f+c, y1, b)], [P(f, 0, a+c), P(f+c, 0, a), P(f+c, y1, a), P(f, y1, a+c)], [P(X, 0, b), P(f+c, 0, b), P(f+c, y1, b), P(X, y1, b)], [P(f+c, 0, a), P(X, 0, a), P(X, y1, a), P(f+c, y1, a)]):
            quad('concrete', q if s > 0 else q[::-1])
# the dark gap where wall meets floor
g, k = .028, .0012
for z0_, z1_ in ((Z0, D),):
    cuts = [-.05, *[v for z in BEAM for v in (z - BW/2, z + BW/2)], D]
    for i in range(0, len(cuts), 2):
        a, b = cuts[i], cuts[i+1]; quad('gap', [(-X+k, 0, b), (-X+k, 0, a), (-X+k, g, a), (-X+k, g, b)])
        for p, q in ((a, min(b, ARCH[0])), (max(a, ARCH[1]), b)):
            if q > p: quad('gap', [(X-k, 0, p), (X-k, 0, q), (X-k, g, q), (X-k, g, p)])
for a, b in ((-X, DOOR[0]), (DOOR[1], X)): quad('gap', [(a, 0, D-k), (b, 0, D-k), (b, g, D-k), (a, g, D-k)])
quad('gap', [(EX['x']-k, 0, EX['z0']), (EX['x']-k, 0, EX['z1']), (EX['x']-k, g, EX['z1']), (EX['x']-k, g, EX['z0'])])

# ── windows: steel frames with frosted panes ──
for a, b in WIN:
    y0, y1 = WY; x = -X - T + .07; nz, ny = 4, 7
    quad('glass', [(x, y0, b), (x, y0, a), (x, y1, a), (x, y1, b)])
    for i in range(nz + 1): z = a + (b - a) * i / nz; w = .022 if i in (0, nz) else .012; box('black', x - .005, x + .035, y0, y1, z - w, z + w, skip='-x,-y,+y')
    for j in range(ny + 1): y = y0 + (y1 - y0) * j / ny; w = .022 if j in (0, ny) else .012; box('black', x - .005, x + .033, y - w, y + w, a, b, skip='-x,-z,+z')
    # the part that opens: a second frame, stay and handle
    ya, yb = y0 + (y1 - y0) * 4 / ny, y0 + (y1 - y0) * 6 / ny; za, zb = a + (b - a) / nz, a + (b - a) * 3 / nz
    for q in ((ya, ya + .035, za, zb), (yb - .035, yb, za, zb), (ya, yb, za, za + .035), (ya, yb, zb - .035, zb)): box('black', x + .03, x + .052, *q, skip='-x')
    box('zinc', x + .05, x + .075, ya + .012, ya + .024, (za+zb)/2 - .07, (za+zb)/2 + .07); box('white', -X - T + .10, -X + .035, y0 - .03, y0 + .004, a - .04, b + .04, skip='-x')
for a, b in SKY:
    y = H + UP - .02; x0, x1 = SX; quad('glass', [(x0, y, a), (x1, y, a), (x1, y, b), (x0, y, b)])
    for i in range(9): x = x0 + (x1 - x0) * i / 8; box('white', x - .02, x + .02, y - .07, y, a, b, skip='+y,-z,+z')
    box('white', x0, x1, y - .06, y, a, a + .03, skip='+y,-x,+x,-z'); box('white', x0, x1, y - .06, y, b - .03, b, skip='+y,-x,+x,+z')

# ── duct along the right side, spiral seam, hangers and grilles ──
dx, dy, dr = 4.55, 4.13, .18; prof = [(i * 9.15 / 38, dr) for i in range(39)]; tube('zinc', (dx, dy, .35), (dx, dy, 9.5), dr, 32, 'a', prof)   # its spiral seam is drawn in the shader
for z in (1.2, 3.6, 6.0, 8.4):
    tube('zinc', (dx, dy, z - .03), (dx, dy, z + .03), dr + .012, 28, 'ab')
    for s in (-1, 1): tube('zinc', (dx + s * (dr + .006), dy, z), (dx + s * (dr + .006), H, z), .005, 6)
for z in (2.0 - .55, 4.25, 6.55, 8.0):
    box('zinc', dx - dr - .045, dx - dr + .06, dy - .075, dy + .075, z - .3, z + .3, skip='+x')
    for i in range(7): y = dy - .055 + i * .0183; box('black', dx - dr - .047, dx - dr - .044, y - .006, y + .004, z - .28, z + .28, skip='+x')
# sprinkler pipe and conduit on the left
tube('zinc', (-4.75, 4.27, .1), (-4.75, 4.27, D), .021, 12, '', [(i * .25, .021) for i in range(39)])
for z in (1.2, 3.6, 6.0, 8.4): tube('zinc', (-4.75, 4.27, z), (-4.75, 4.20, z), .010, 8, 'b'); tube('zinc', (-4.75, 4.205, z), (-4.75, 4.20, z), .020, 12, 'ab'); tube('zinc', (-4.75, 4.27, z - .025), (-4.75, 4.27, z + .025), .028, 12, 'ab'); tube('zinc', (-4.75, 4.27, z + .3), (-4.75, H, z + .3), .004, 6)

for x, z in ((-3.4, 3.6), (3.2, 6.0)): tube('white', (x, H, z), (x, H - .05, z), .055, 20, 'b', [(0, .055), (.03, .055), (.05, .04)])   # smoke alarms
# ── track lights ──
def spot(x, y, z, tx, ty, tz):
    a = Vector((x, y, z)); d = (Vector((tx, ty, tz)) - a).normalized(); box('black', x - .06, x + .06, y - .035, y, z - .017, z + .017); tube('black', (x, y - .03, z), (x, y - .10, z), .006, 8); c = Vector((x, y - .13, z))
    tube('black', c - d * .07, c + d * .10, .036, 20, 'a'); tube('black', c + d * .10, c + d * .085, .031, 20); R = c + d * .088; s = d.orthogonal().normalized(); t = d.cross(s); quad('opal', [R + (s * cos(q * pi / 8) + t * sin(q * pi / 8)) * .030 for q in range(16)])
for zt, spots in ((2.15, [(-3.6, -4.6, .0), (-1.9, -2.2, .0), (-.45, -.5, .0), (1.0, 1.0, .0), (2.5, 2.8, .0), (3.7, 4.4, .0)]), (5.6, [(-3.4, -2.2, 5.2), (-2.4, -4.4, 2.2), (.6, 1.5, 4.9), (2.0, 3.6, 7.0), (3.4, 4.6, 2.4)])):
    yt = 4.22; box('black', -4.1, 4.1, yt, yt + .034, zt - .018, zt + .018)
    for x in (-3.9, -1.9, 0, 1.9, 3.9): tube('zinc', (x, yt + .03, zt), (x, H, zt), .0025, 6)
    for x, tx, tz in spots: spot(x, yt, zt, tx, 1.5, tz)

# ── the sliding steel door on its rail, and what hangs beside it (front faces look at -z) ──
z = D; a, b, h = DOOR; box('door', a - .10, b + .10, .012, h + .06, D - .075, D - .02, skip='+z')
for q in ((a - .10, a + .02), (b - .02, b + .10), ((a+b)/2 - .05, (a+b)/2 + .05)): box('door', *q, .012, h + .06, D - .087, D - .07, skip='+z')
for y in (.012, h * .5, h - .06): box('door', a + .02, b - .02, y, y + .12, D - .086, D - .07, skip='+z')
box('black', a - 2.45, b + .25, h + .13, h + .19, D - .09, D - .045); 
for x in (a - 2.3, a - 1.2, a - .1, (a+b)/2, b + .1): box('black', x - .03, x + .03, h + .10, h + .22, D - .05, D)
for x in (a + .25, b - .25): box('black', x - .045, x + .045, h - .12, h + .16, D - .10, D - .085); tube('black', (x, h + .19, D - .115), (x, h + .19, D - .06), .055, 20, 'a')
tube('black', (a + .10, .92, D - .13), (a + .10, 1.42, D - .13), .012, 12, 'ab')
for y in (.95, 1.39): tube('black', (a + .10, y, D - .13), (a + .10, y, D - .08), .009, 10)
# extinguisher left of the door as you leave (x about 4.1)
ex, ey, ez = 4.25, .62, D - .10
tube('red', (ex, ey - .26, ez), (ex, ey + .23, ez), .078, 28, 'a', [(0, .072), (.012, .078), (.40, .078), (.44, .068), (.468, .045), (.49, .026)])
tube('black', (ex, ey + .225, ez), (ex, ey + .27, ez), .022, 14, 'b'); box('black', ex - .012, ex + .012, ey + .265, ey + .285, ez - .13, ez + .03); box('black', ex - .010, ex + .010, ey + .30, ey + .312, ez - .12, ez + .03, rot=Matrix.Rotation(-.16, 3, 'X'), at=(ex, ey + .30, ez + .03))
pts = [(ex + .02, ey + .25, ez - .02), (ex + .085, ey + .25, ez - .03), (ex + .115, ey + .16, ez - .035), (ex + .110, ey + .02, ez - .03), (ex + .098, ey - .12, ez - .03)]
for p, q in zip(pts, pts[1:]): tube('black', p, q, .0095, 10, 'ab')
tube('black', pts[-1], (ex + .092, ey - .22, ez - .03), .016, 12, 'ab', [(0, .012), (.10, .021)]); box('white', ex - .05, ex + .05, ey - .10, ey + .08, ez - .0805, ez - .079)
box('zinc', ex - .02, ex + .02, ey - .05, ey + .15, ez + .075, D)
def flat(m, pts, z):
    if sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1])) > 0: pts = pts[::-1]
    quad(m, [(x, y, z) for x, y in pts])
def stroke(m, a, b, w, z):
    d = Vector((b[0]-a[0], b[1]-a[1])); L = d.length; d.normalize(); n = Vector((-d.y, d.x)) * w; e_ = d * w * .6; P = [Vector(a) - e_ - n, Vector(a) - e_ + n, Vector(b) + e_ + n, Vector(b) + e_ - n]; flat(m, [(p.x, p.y) for p in P], z)
def disc(m, c, r, z, n=18): flat(m, [(c[0] - cos(2*pi*k/n) * r, c[1] + sin(2*pi*k/n) * r) for k in range(n)], z)
# sign over it
sy = 1.62; box('red', ex - .10, ex + .10, sy - .10, sy + .10, D - .006, D, skip='+z'); f = D - .0065
stroke('white', (ex + .02, sy - .065), (ex + .02, sy + .02), .022, f); stroke('white', (ex + .02, sy + .045), (ex + .02, sy + .055), .009, f); stroke('white', (ex - .015, sy + .062), (ex + .045, sy + .055), .005, f); stroke('white', (ex + .05, sy + .05), (ex + .066, sy - .03), .005, f)
flat('white', [(ex - .03, sy - .07), (ex - .055, sy - .06), (ex - .07, sy - .025), (ex - .055, sy + .03), (ex - .045, sy), (ex - .03, sy + .045), (ex - .018, sy + .005), (ex - .012, sy - .04)][::-1], f)
# way out sign over the door, lit
qx, qy = (a + b) / 2, h + .52; box('zinc', qx - .19, qx + .19, qy - .10, qy + .10, D - .055, D, skip='+z'); box('green', qx - .175, qx + .175, qy - .085, qy + .085, D - .058, D - .05, skip='+z'); f = D - .0585
W_ = lambda x, y: (qx + .07 - x * .9, qy + y * .9)
disc('opal', W_(.012, .062), .0125, f)
for p, q, w in (((.004, .040), (-.012, -.004), .0125), ((-.012, -.006), (.022, -.028), .0075), ((.022, -.028), (.012, -.068), .0065), ((-.014, -.006), (-.030, -.036), .0075), ((-.030, -.036), (-.064, -.040), .0065), ((.008, .040), (.034, .018), .0055), ((.034, .018), (.054, .030), .005), ((.0, .040), (-.032, .030), .0055), ((-.032, .030), (-.044, .004), .005)): stroke('opal', W_(*p), W_(*q), w, f)
flat('opal', [(qx - .035, qy - .068), (qx - .035, qy + .068), (qx - .105, qy + .068), (qx - .105, qy - .068)][::-1], f)
# switches, sockets, conduit, a junction box
for (x, y) in ((.42, 1.08), (.42, 1.17)): box('white', x - .041, x + .041, y - .041, y + .041, D - .010, D, skip='+z'); box('white', x - .028, x + .028, y - .028, y + .028, D - .015, D - .009, skip='+z')
tube('zinc', (.42, 1.21, D - .014), (.42, H, D - .014), .010, 10)
for x in (-1.4, -4.2): box('white', x - .041, x + .041, .30, .382, D - .010, D, skip='+z'); disc('gap', (x, .341), .020, D - .0104)
box('zinc', X - .06, X, 1.35, 1.65, 4.0, 4.24); tube('zinc', (X - .02, 1.65, 4.12), (X - .02, H, 4.12), .010, 10); tube('zinc', (X - .02, 1.35, 4.08), (X - .02, .45, 4.08), .010, 10); box('white', X - .035, X, .34, .45, 4.03, 4.13)
# low flat radiators under the windows
for a, b in WIN:
    a, b = a + .1, b - .1; box('white', -X + .05, -X + .062, .16, .74, a, b, skip='-x'); box('white', -X + .10, -X + .112, .16, .74, a, b); box('white', -X + .05, -X + .112, .74, .748, a, b)
    n = int((b - a) / .05)
    for i in range(n): z = a + (b - a) * (i + .5) / n; box('white', -X + .112, -X + .117, .20, .70, z - .014, z + .014, skip='-x')
    tube('white', (-X + .08, .20, b), (-X + .08, .20, b + .10), .009, 8); tube('white', (-X + .08, .20, b + .10), (-X + .08, 0, b + .10), .009, 8); tube('white', (-X + .08, .70, b), (-X + .08, .70, b + .05), .016, 12, 'b')

# ── bench ──
bx, bz, bl, bw, bh = -3.45, 7.75, 1.9, .42, .44; r = .006
box('oak', bx - bl/2, bx + bl/2, bh - .055, bh, bz - bw/2, bz + bw/2)
for s in (-1, 1):
    x = bx + s * (bl/2 - .22)
    for t in (-1, 1): box('leg', x - .025, x + .025, .004, bh - .055, bz + t * (bw/2 - .035) - .006, bz + t * (bw/2 - .035) + .006)
    box('leg', x - .025, x + .025, 0, .012, bz - bw/2 + .03, bz + bw/2 - .03); box('leg', x - .025, x + .025, bh - .067, bh - .055, bz - bw/2 + .03, bz + bw/2 - .03)

# every face of the shell looks into the space it bounds
CELLS = [(-X, X, 0, H, -.0565, D), (X+T, EX['x'], 0, EX['h'], EX['z0'], EX['z1']), (X, X+T, 0, ARCH[2], ARCH[0], ARCH[1])] + [(-X-T, -X, *WY, a, b) for a, b in WIN] + [(*SX, H, H+UP, a, b) for a, b in SKY]
for n in ('wall', 'gap', 'back', 'floor', 'glass'):
    for f in B[n].faces:
        f.normal_update(); p = f.calc_center_median()
        for x0, x1, y0, y1, z0, z1 in CELLS:
            c = Vector(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)); lo, hi = (x0, y0, z0), (x1, y1, z1); k = max(range(3), key=lambda i: abs(f.normal[i])); t = .10 if n == 'glass' else .003
            if (abs(p[k] - lo[k]) < t or abs(p[k] - hi[k]) < t) and all(lo[i] - .2 < p[i] < hi[i] + .2 for i in range(3) if i != k) and lo[k] - t < p[k] < hi[k] + t:
                if f.normal.dot(c - p) < 0: f.normal_flip()
                break
        else: print('loose', n, p)
for f in B['concrete'].faces:
    f.normal_update(); p = f.calc_center_median(); a = min(BEAM, key=lambda z: abs(z - p.z))
    q = Vector((0, 0, -1e3)) if False else None
    out = Vector((0, -1, 0)) if p.y > H - 1e-3 else p - (Vector((p.x, H, a)) if p.y > H - BD - 1e-4 else Vector((math.copysign(X + .2, p.x), p.y, a)))
    if f.normal.dot(out) < 0: f.normal_flip()

# ── into Blender's axes ──
O = {}
for n, b in B.items():
    if not b.faces: b.free(); continue
    for v in b.verts: x, y, z = v.co; v.co = (x, -z, y)
    me = bpy.data.meshes.new(n); b.to_mesh(me); b.free(); me.materials.append(M[n]); o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); O[n] = o
