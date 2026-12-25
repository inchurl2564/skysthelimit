"""Engraved portraits of the deceased: each is a small 3D model (signed distance fields), lit, then cut into
swelling lines that wrap the form, like a banknote. Run: python3 tools/portraits.py [name ...]"""
import sys, os
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
OUT = os.environ.get('OUT', 'img')
V = lambda *a: np.array(a, dtype=np.float32)
ln = lambda p: np.sqrt((p * p).sum(-1))
def sph(p, c, r): return ln(p - V(*c)) - r
def ell(p, c, r):
    q = (p - V(*c)); r = V(*r); k = ln(q / r); return k * (k - 1) / (ln(q / (r * r)) + 1e-6)
def cap(p, a, b, r, r2=None):
    a, b = V(*a), V(*b); pa, ba = p - a, b - a; h = np.clip((pa @ ba) / (ba @ ba), 0, 1); return ln(pa - h[..., None] * ba) - (r if r2 is None else r + (r2 - r) * h)
def box(p, c, b, r=.03):
    q = np.abs(p - V(*c)) - V(*b) + r; return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def cyl(p, c, r, h, ax=2, e=.02):   # disc along an axis
    q = p - V(*c); o = [i for i in range(3) if i != ax]
    d = np.stack([np.hypot(q[..., o[0]], q[..., o[1]]) - r + e, np.abs(q[..., ax]) - h + e], -1); return np.minimum(d.max(-1), 0) + ln(np.maximum(d, 0)) - e
def tor(p, c, R, r, ax=2):
    q = p - V(*c); o = [i for i in range(3) if i != ax]; return np.hypot(np.hypot(q[..., o[0]], q[..., o[1]]) - R, q[..., ax]) - r
def rot(p, a, ax):
    c, s = np.cos(a), np.sin(a); i, j = [(1, 2), (2, 0), (0, 1)][ax]; q = p.copy(); q[..., i] = c * p[..., i] + s * p[..., j]; q[..., j] = -s * p[..., i] + c * p[..., j]; return q
def U(*d): return np.minimum.reduce(d)
def su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def cut(a, b): return np.maximum(a, -b)
# each scene returns (distance, tone) - tone darkens a material: 0 pale, 1 black
def mix(*parts):
    d = np.stack([x[0] for x in parts]); t = np.array([x[1] for x in parts], dtype=np.float32); i = d.argmin(0); return d.min(0), t[i]

def spinner(p):
    p = rot(rot(p, -.55, 0), .35, 1); d = cyl(p, (0, 0, 0), .43, .13, e=.06); rings = []; dark = []; holes = 9
    for a in (np.pi / 2, np.pi / 2 + 2.094, np.pi / 2 + 4.189):
        c = (.98 * np.cos(a), .98 * np.sin(a), 0); d = su(d, cyl(p, c, .44, .13, e=.06), .28)
        holes = np.minimum(holes, cyl(p, c, .29, .3)); rings.append(tor(p, c, .25, .07)); dark.append(cyl(p, c, .2, .07)); dark.append(tor(p, c, .125, .035))
    d = cut(d, holes); hub = cyl(p, (0, 0, .12), .27, .1, e=.05)
    return mix((d, .42), (U(*rings), .05), (U(*dark), .5), (cut(hub, sph(p, (0, 0, .62), .45)), .0))
def phone(p):
    p = rot(rot(p, .3, 0), -.25, 1); q = rot(p, .5, 2)
    h = U(cap(q, (-.75, .16, 0), (.75, .16, 0), .17), 9 + 0 * q[..., 0]); h = su(h, cyl(q, (-.95, -.02, 0), .34, .2, 1, .08), .16); h = su(h, cyl(q, (.95, -.02, 0), .34, .2, 1, .08), .16)
    holes = np.minimum.reduce([cyl(q, (x + .13 * np.cos(a), -.24, .13 * np.sin(a)), .035, .06, 1) for x in (-.95, .95) for a in np.arange(6) * 1.047])
    t = np.linspace(0, 1, 26); pts = [(1.1 + .16 * np.sin(k * 19) , -.35 - 1.0 * k, .16 * np.cos(k * 19)) for k in t]
    cord = np.minimum.reduce([cap(q, pts[i], pts[i + 1], .04) for i in range(25)])
    return mix((h, .5), (holes, 1), (cord, .55))
def vine(p):
    p = rot(rot(p, -.2, 0), .35, 1); body = box(p, (0, 0, 0), (.62, 1.12, .09), .09); scr = box(p, (0, .02, .085), (.54, .9, .02), .02)
    play = np.maximum(np.maximum(np.abs(p[..., 2] - .12) - .03, -p[..., 0] - .16), np.abs(p[..., 1] - .02) * .87 + p[..., 0] * .5 - .16)
    n = 44; k = np.linspace(0, 1, n); pts = [(.86 * np.cos(9.5 * x + .4), -1.3 + 2.55 * x, .42 * np.sin(9.5 * x + .4)) for x in k]
    stem = np.minimum.reduce([cap(p, pts[i], pts[i + 1], .045) for i in range(n - 1)]); leaves = []
    for i in range(3, n, 6):
        c = V(*pts[i]); q = rot(p - c - V(.14 * np.sign(pts[i][0]), .1, .05), .7 * np.sign(pts[i][0]) + i, 2); leaves.append(ell(q, (0, 0, 0), (.24, .14, .045)))
    return mix((body, .25), (scr, .85), (play, 0), (stem, .5), (np.minimum.reduce(leaves), .22))
def quibi(p):   # a stopwatch
    p = rot(rot(p, -.15, 0), .4, 1); c = cyl(p, (0, -.12, 0), .95, .16, e=.07); face = cyl(p, (0, -.12, .14), .8, .04)
    ticks = np.minimum.reduce([box(rot(p - V(0, -.12, 0), a, 2), (0, .66, .185), (.028, .075 if i % 3 == 0 else .035, .012), .005) for i, a in enumerate(np.arange(12) * np.pi / 6)])
    hand = U(cap(p, (0, -.12, .22), (.4, .3, .22), .03), sph(p, (0, -.12, .2), .075)); st = U(cyl(p, (0, .93, 0), .09, .14, 1), cyl(p, (0, 1.12, 0), .17, .08, 1), tor(p, (0, 1.3, 0), .22, .04))
    q = rot(p - V(0, -.12, 0), -.75, 2); st = U(st, box(q, (0, 1.05, 0), (.08, .13, .08), .03))
    return mix((c, .35), (face, 0), (ticks, 1), (hand, 1), (st, .45))
def man(p, J, r=.13, head=.23):
    d = 9 + 0 * p[..., 0]
    for a, b, ra, rb in J: d = su(d, cap(p, a, b, ra, rb), .05)
    return d
def dab(p):
    p = rot(p, .25, 1); p = p + V(0, .05, 0)
    b = man(p, [((0, .0, 0), (.03, .62, 0), .24, .29), ((-.13, -.1, 0), (-.34, -.66, .06), .16, .12), ((-.34, -.66, .06), (-.42, -1.25, 0), .12, .09), ((.13, -.1, 0), (.36, -.64, .1), .16, .12), ((.36, -.64, .1), (.5, -1.25, 0), .12, .09),
        ((.28, .72, 0), (.72, .98, 0), .12, .1), ((.72, .98, 0), (1.22, 1.3, 0), .1, .075), ((-.24, .72, .06), (-.62, .74, .3), .12, .1), ((-.62, .74, .3), (-.12, 1.02, .5), .1, .075)])
    head = ell(p, (-.2, 1.02, .2), (.2, .25, .22)); cp = np.maximum(ell(p, (-.2, 1.08, .19), (.24, .25, .25)), -(p[..., 1] - 1.08)); brim = ell(rot(p - V(-.38, 1.08, .4), .5, 1), (0, 0, 0), (.2, .025, .2))
    shoes = U(ell(p, (-.44, -1.33, .08), (.13, .08, .22)), ell(p, (.54, -1.33, .08), (.13, .08, .22)))
    return mix((b, .4), (head, .1), (U(cp, brim), .8), (shoes, .8))
def plank(p):
    p = rot(rot(p, -.22, 0), .5, 1); q = p - V(0, .3, 0)
    b = man(q, [((-.35, .0, 0), (.35, .02, 0), .2, .17), ((.35, .02, .1), (1.15, 0, .1), .13, .09), ((.35, .02, -.1), (1.15, 0, -.1), .13, .09), ((-.4, -.02, .24), (.3, -.02, .28), .085, .065), ((-.4, -.02, -.24), (.3, -.02, -.28), .085, .065)])
    head = ell(q, (-.78, .0, 0), (.24, .19, .19)); sh = U(ell(q, (1.26, -.04, .1), (.08, .19, .09)), ell(q, (1.26, -.04, -.1), (.08, .19, .09)))
    desk = box(p, (0, .04, 0), (.62, .05, .5), .02); legs = U(*[box(p, (x, -.55, z), (.045, .58, .045), .01) for x in (-.52, .52) for z in (-.42, .42)]); dr = box(p, (.33, -.28, 0), (.2, .27, .42), .02); kn = sph(p, (.33, -.2, .44), .035)
    return mix((b, .35), (head, .05), (sh, .85), (U(desk, legs, dr), .5), (kn, 0))
def tv(p):
    p = rot(rot(p, -.12, 0), .42, 1); s = box(p, (0, .28, 0), (1.25, .75, .06), .04); scr = box(p, (0, .28, .06), (1.17, .67, .015), .01); st = U(box(p, (0, -.58, 0), (.09, .14, .05)), cyl(p, (0, -.73, .05), .45, .035, 1))
    g = p - V(.1, -.3, .85); fr = U(*[cut(box(g, (x, 0, 0), (.36, .24, .05), .08), box(g, (x, 0, 0), (.28, .165, .2), .05)) for x in (-.4, .4)], box(g, (0, .08, 0), (.1, .05, .05), .03)); tm = U(cap(g, (-.77, .1, 0), (-.72, .08, -.75), .035), cap(g, (.77, .1, 0), (.72, .08, -.75), .035)); lens = U(*[box(g, (x, 0, 0), (.29, .18, .012), .01) for x in (-.4, .4)])
    return mix((s, .7), (scr, .28), (st, .6), (U(fr, tm), 0), (lens, .9))
def ipod(p):
    p = rot(rot(p, -.15, 0), .4, 1); b = box(p, (0, 0, 0), (.68, 1.12, .15), .12); scr = box(p, (0, .55, .15), (.52, .37, .015), .01); w = cyl(p, (0, -.42, .15), .43, .015); c = cyl(p, (0, -.42, .165), .16, .012)
    k = np.linspace(0, 1, 34); pts = [(.2 + .95 * np.sin(2.6 * x), 1.1 + .45 * np.sin(3.1 * x) - 2.2 * x * x, .1 + .25 * np.sin(5 * x)) for x in k]; wire = np.minimum.reduce([cap(p, pts[i], pts[i + 1], .024) for i in range(33)]); e = V(*pts[-1]); bud = U(sph(p, e, .13), cap(p, e, e + V(.02, -.3, 0), .045))
    return mix((b, .08), (scr, .6), (w, .32), (c, .02), (U(wire, bud), .0))
def hover(p):
    p = rot(rot(p, -.35, 0), .5, 1) + V(0, .25, 0); a = cap(p, (-.95, 0, 0), (-.1, 0, 0), .25, .13); b = cap(p, (.95, 0, 0), (.1, 0, 0), .25, .13); q = np.maximum(U(a, b), p[..., 1] - .17); pads = U(box(p, (-.55, .17, 0), (.27, .025, .18), .02), box(p, (.55, .17, 0), (.27, .025, .18), .02))
    wh = U(cyl(p, (-1.2, -.06, 0), .38, .13, 0, .06), cyl(p, (1.2, -.06, 0), .38, .13, 0, .06)); hub = U(cyl(p, (-1.32, -.06, 0), .2, .04, 0), cyl(p, (1.32, -.06, 0), .2, .04, 0))
    sm = 9 + 0 * p[..., 0]
    for i, (x, y, r) in enumerate([(.0, .3, .13), (.06, .5, .18), (-.08, .72, .23), (.1, .95, .27), (-.12, 1.2, .3), (.14, 1.38, .26), (.34, 1.15, .2), (-.36, 1.36, .2)]): sm = su(sm, sph(p, (x, y, 0), r), .09)
    return mix((q, .25), (pads, .8), (wh, .85), (hub, .1), (sm, .0))
def bucket(p):
    q = rot(rot(p, .3, 1) - V(.1, .42, 0), -2.15, 2); h = np.clip((q[..., 1] + .6) / 1.2, 0, 1); R = .42 + .26 * h; rr = np.hypot(q[..., 0], q[..., 2])
    b = np.maximum((np.abs(rr - R) - .03) * .9, np.abs(q[..., 1]) - .6); bot = cyl(q, (0, -.58, 0), .43, .03, 1); rims = U(tor(q, (0, .6, 0), .69, .045, 1), tor(q, (0, .1, 0), .6, .02, 1), tor(q, (0, -.25, 0), .52, .02, 1)); 
    r = np.random.default_rng(4); ice = []; w = 9 + 0 * p[..., 0]; g = rot(p, .3, 1)
    for i in range(15):
        x, y, z = .72 + r.uniform(-.24, .24), r.uniform(-1.25, .1), r.uniform(-.25, .3); ice.append(box(rot(rot(g - V(x, y, z), r.uniform(0, 3), 2), r.uniform(0, 3), 1), (0, 0, 0), (.11, .11, .11), .025))
    for x, a, bb in ((.62, .05, -1.0), (.8, .08, -.75), (.94, -.05, -1.2)): w = su(w, cap(g, (x, a, .02), (x + .04, bb, .05), .09, .03), .08)
    return mix((U(b, bot), .35), (rims, .1), (np.minimum.reduce(ice), .0), (w, .22))
def vhs(p):
    p = rot(rot(p, -.62, 0), .45, 1); b = box(p, (0, 0, 0), (1.25, .75, .17), .04); win = box(p, (0, .0, .17), (.78, .29, .03), .02); b = cut(b, win); under = box(p, (0, 0, .06), (.8, .3, .07), .01); reels = U(*[cut(cyl(p, (x, 0, .14), .2, .03), cyl(p, (x, 0, .16), .09, .1)) for x in (-.45, .45)])
    teeth = U(*[box(rot(p - V(x, 0, 0), a, 2), (0, .1, .15), (.02, .04, .025), .005) for x in (-.45, .45) for a in np.arange(6) * 1.047]); lab = box(p, (0, .54, .172), (.95, .13, .012), .01); lin = U(*[box(p, (-.1, y, .186), (.75, .009, .006), .002) for y in (.5, .57)]); lid = box(p, (0, -.72, 0), (1.2, .06, .185), .02)
    return mix((b, .72), (under, .95), (U(reels, teeth), .0), (lab, 0), (lin, .9), (lid, .55))
def rage(p):   # a crude grinning head
    p = rot(p, .35, 1); h = ell(p, (0, .1, 0), (.88, 1.0, .8)); h = su(h, ell(p, (.05, -.6, .22), (.62, .42, .5)), .3)
    m = ell(rot(p - V(0, -.33, .72), .12, 2), (0, 0, 0), (.62, .3, .4)); m = np.maximum(m, -ell(p, (0, .12, .8), (.8, .34, .8))); h = cut(h, m)
    teeth = np.maximum(ell(p, (0, -.36, .5), (.6, .32, .3)), -ell(p, (0, .1, .8), (.8, .34, .8))); gaps = U(*[box(p, (x, -.45, .8), (.012, .3, .2), .005) for x in np.arange(-.45, .5, .15)]); teeth = cut(teeth, gaps)
    eyes = U(ell(p, (-.32, .36, .66), (.2, .15, .12)), ell(p, (.34, .4, .66), (.23, .19, .12))); pup = U(sph(p, (-.27, .35, .77), .05), sph(p, (.38, .39, .77), .055)); br = U(cap(p, (-.6, .56, .62), (-.12, .66, .75), .05), cap(p, (.12, .7, .76), (.66, .72, .56), .05)); wr = U(cap(p, (-.62, -.02, .62), (-.72, -.32, .5), .025), cap(p, (.62, .0, .62), (.72, -.3, .5), .025), cap(p, (-.25, .86, .55), (.25, .9, .53), .022))
    return mix((h, .12), (teeth, 0), (eyes, 0), (U(pup, br, wr), 1))
def brow(p):
    p = rot(p, .12, 1); q = p - V(0, -.25, 0); ball = sph(q, (0, 0, -.35), .82); ir = np.maximum(ball - .02, np.hypot(q[..., 0] - .05, q[..., 1]) - .31); pu = np.maximum(ball - .035, np.hypot(q[..., 0] - .05, q[..., 1]) - .14); gl = sph(q, (.15, .12, .48), .055)
    lid = cut(ell(q, (0, 0, -.35), (1.3, .92, .9)), ell(q, (0, -.02, .5), (.98, .44, 1.2))); 
    pts = [(-1.15, .62, .1), (-.7, .88, .3), (-.1, 1.06, .42), (.5, 1.04, .38), (1.25, .66, .08)]; rs = [.09, .16, .15, .1, .02]; b = 9 + 0 * p[..., 0]
    for i in range(4): b = su(b, cap(p, pts[i], pts[i + 1], rs[i], rs[i + 1]), .05)
    la = U(*[cap(q, (.98 * np.sin(a), .42 * np.cos(a) - .02, .42), (1.18 * np.sin(a) + .06, .42 * np.cos(a) + .2, .62), .026, .006) for a in np.linspace(-1.1, 1.2, 13)])
    return mix((ball, 0), (ir, .55), (pu, 1), (gl, 0), (lid, .1), (b, 1), (la, 1))
def record(p):
    p = rot(rot(p, -.75, 0), .3, 1); d = cyl(p, (0, 0, 0), 1.2, .035); rr = np.hypot(p[..., 0], p[..., 1]); d = d + .006 * np.sin(rr * 95) * (rr > .45); lab = cyl(p, (0, 0, .03), .4, .02); hole = cyl(p, (0, 0, .05), .05, .02); arm = U(cap(p, (1.2, 1.0, .3), (.62, .1, .16), .05), box(rot(p - V(.58, .04, .13), .55, 2), (0, 0, 0), (.09, .17, .06)), cyl(p, (1.2, 1.0, .15), .16, .2))
    return mix((d, .82), (lab, .0), (hole, 1), (arm, .15))
def urn(p):
    p = rot(p, .3, 1); r = np.hypot(p[..., 0], p[..., 2]); y = p[..., 1]
    b = ell(p, (0, .12, 0), (.68, .62, .68)); b = su(b, cap(p, (0, -.4, 0), (0, -.85, 0), .2, .15), .2); b = su(b, cyl(p, (0, -1.02, 0), .46, .07, 1, .03), .12); b = su(b, cyl(p, (0, .72, 0), .34, .1, 1), .12); lid = su(ell(p, (0, .86, 0), (.46, .17, .46)), sph(p, (0, 1.14, 0), .11), .12); b = np.where(np.abs(y - .12) < .16, b + .012 * np.cos(np.arctan2(p[..., 2], p[..., 0]) * 24), b); ha = U(tor(p, (-.72, .3, 0), .22, .05), tor(p, (.72, .3, 0), .22, .05)); band = U(tor(p, (0, .32, 0), .67, .03, 1), tor(p, (0, -.08, 0), .665, .03, 1))
    return mix((b, .35), (lid, .5), (ha, .5), (band, 0))
def jeeves(p):   # a butler, bowing
    p = rot(p, -.45, 1) + V(.28, -.02, 0); lean = rot(p - V(0, -.25, 0), -.2, 2)
    legs = U(cap(p, (-.09, -.3, .1), (-.1, -1.32, .12), .13, .085), cap(p, (-.09, -.3, -.1), (-.1, -1.32, -.12), .13, .085)); shoes = U(ell(p, (-.0, -1.38, .13), (.21, .07, .1)), ell(p, (-.0, -1.38, -.13), (.21, .07, .1)))
    coat = su(cap(lean, (0, .05, 0), (.02, .72, 0), .24, .27), cap(lean, (-.16, -.05, 0), (-.3, -.62, 0), .16, .05), .08); shirt = ell(lean, (.17, .62, 0), (.14, .28, .13)); bow = U(ell(lean, (.27, .9, .08), (.04, .06, .08)), ell(lean, (.27, .9, -.08), (.04, .06, .08)))
    head = su(ell(lean, (.13, 1.22, 0), (.2, .25, .19)), ell(lean, (.33, 1.18, 0), (.06, .06, .035)), .04); hair = np.maximum(ell(lean, (.07, 1.28, 0), (.24, .23, .215)), lean[..., 0] - .12)
    arm = U(cap(lean, (.05, .78, .27), (.12, .32, .36), .1, .085), cap(p, (.38, .02, .36), (.82, .16, .3), .085, .065)); back = U(cap(lean, (.0, .78, -.27), (-.22, .36, -.32), .1, .08), cap(lean, (-.22, .36, -.32), (-.3, .3, .0), .08, .07))
    arm = su(arm, cap(lean, (.12, .32, .36), (.2, .24, .36), .085), .05); glove = sph(p, (.9, .18, .29), .085); tray = U(cyl(p, (.98, .27, .24), .42, .018, 1), tor(p, (.98, .29, .24), .42, .022, 1))
    q = p - V(.98, .62, .24); lens = tor(q, (0, .1, 0), .2, .032); gl = cyl(q, (0, .1, 0), .19, .012); hd = cap(q, (0, -.12, 0), (0, -.32, 0), .036)
    return mix((U(legs, coat, arm, back), .78), (shoes, .95), (shirt, 0), (bow, .9), (head, 0), (hair, .5), (glove, 0), (tray, .12), (U(lens, hd), .6), (gl, .0))
def penny(p):
    p = rot(rot(p, -.3, 0), .5, 1); d = cyl(p, (0, 0, 0), 1.25, .1, e=.03); rim = tor(p, (0, 0, .1), 1.19, .05); dots = 9 + 0 * p[..., 0]
    for a in np.arange(36) * np.pi / 18: dots = np.minimum(dots, sph(p, (1.07 * np.cos(a), 1.07 * np.sin(a), .1), .022))
    z = .1; f = lambda c, r: ell(p, (*c, z), (*r, .13)); h = su(f((-.02, .3), (.36, .42)), f((.02, -.42), (.3, .34)), .15); h = su(h, f((-.02, -.86), (.62, .3)), .2); h = su(h, f((.36, .24), (.12, .06)), .05); h = su(h, f((.26, -.02), (.12, .14)), .06); wreath = U(*[ell(rot(p - V(-.02 + .39 * np.cos(a), .34 + .42 * np.sin(a), .2), a, 2), (0, 0, 0), (.06, .14, .04)) for a in np.linspace(.6, 3.2, 8)]); eye = ell(p, (.2, .3, .22), (.05, .025, .03)); h = np.maximum(h, np.hypot(p[..., 0], p[..., 1]) - 1.02)
    return mix((d, .38), (U(rim, dots), .1), (h, .08), (wreath, .2), (eye, .9))
def modem(p):
    p = rot(rot(p, .42, 0), .5, 1) + V(0, .3, 0); b = box(p, (0, 0, 0), (1.15, .2, .68), .06); face = box(p, (0, 0, .68), (1.05, .13, .015), .01); led = U(*[cyl(p, (x, 0, .7), .034, .02) for x in np.linspace(-.85, .35, 8)]); vent = U(*[box(p, (x, .2, -.2), (.03, .012, .3), .005) for x in np.linspace(-.8, .8, 11)])
    q = rot(p - V(0, .56, .12), .25, 1); h = cap(q, (-.6, .1, 0), (.6, .1, 0), .13); h = su(h, cyl(q, (-.78, -.05, 0), .25, .15, 1, .06), .12); h = su(h, cyl(q, (.78, -.05, 0), .25, .15, 1, .06), .12)
    t = np.linspace(0, 1, 40); pts = [(-1.0 - .28 * k - .1 * np.sin(k * 45), .5 - .95 * k + .25 * np.sin(k * 3), .25 + .1 * np.cos(k * 45) + .3 * k) for k in t]; cord = np.minimum.reduce([cap(p, pts[i], pts[i + 1], .032) for i in range(39)])
    return mix((b, .15), (face, .9), (led, 0), (vent, 1), (h, .62), (cord, .6))
def handsix(p):   # count them
    p = rot(rot(p, -.1, 0), .3, 1) + V(0, .18, 0); palm = su(ell(p, (0, -.28, 0), (.6, .58, .2)), cap(p, (0, -.7, 0), (.02, -1.5, -.02), .3, .27), .15); d = palm
    for x, a, l in ((-.5, -.36, .72), (-.29, -.19, .95), (-.07, -.06, 1.04), (.15, .07, 1.0), (.36, .2, .84)):
        x0, y0 = x * .95, .06; m = (x0 + np.sin(a) * l * .52, y0 + np.cos(a) * l * .52, .05); e = (x0 + np.sin(a) * l, y0 + np.cos(a) * l, .12); f = su(cap(p, (x0, y0, 0), m, .125, .11), cap(p, m, e, .11, .085), .02); d = su(d, f, .045)
    th = su(cap(p, (.42, -.45, .05), (.86, -.12, .16), .15, .125), cap(p, (.86, -.12, .16), (1.02, .26, .2), .12, .09), .03); d = su(d, th, .1); cuff = cut(cyl(p, (0, -1.42, 0), .43, .22, 1, .05), cyl(p, (0, -1.3, 0), .36, .3, 1))
    return mix((d, .06), (cuff, .8))
def blind(p):   # a sealed box, with something in it
    p = rot(rot(p, .36, 0), .6, 1) + V(0, .42, 0); b = box(p, (0, 0, 0), (.68, .72, .68), .03); tape = U(box(p, (0, .725, 0), (.69, .008, .1), .004), box(p, (0, .55, .685), (.1, .18, .008), .004)); fl = box(rot(p - V(-.0, .74, .68), -.7, 0), (0, .0, .22), (.66, .012, .22), .008)
    ears = U(ell(rot(p - V(-.24, 1.18, 0), .16, 2), (0, 0, 0), (.15, .55, .1)), ell(rot(p - V(.26, 1.18, 0), -.2, 2), (0, 0, 0), (.15, .55, .1))); inn = U(ell(rot(p - V(-.24, 1.18, .07), .16, 2), (0, 0, 0), (.08, .42, .06)), ell(rot(p - V(.26, 1.18, .07), -.2, 2), (0, 0, 0), (.08, .42, .06)))
    g = p - V(0, -.12, .69); arc = np.maximum(np.abs(np.hypot(g[..., 0], g[..., 1] - .1) - .2) - .055, np.abs(g[..., 2]) - .03); arc = np.maximum(arc, -np.maximum(-(g[..., 0]) - .0, g[..., 1] - .1) if False else -(g[..., 1] - .1) - (g[..., 0] > 0) * .25); qm = U(arc, box(g, (.03, -.2, 0), (.05, .09, .03), .01), box(g, (.03, -.42, 0), (.055, .055, .03), .01))
    return mix((b, .2), (tape, .75), (ears, .45), (inn, 0), (qm, 1))
S = dict(jeeves=jeeves, penny=penny, modem=modem, hand=handsix, box=blind, spinner=spinner, phone=phone, vine=vine, quibi=quibi, dab=dab, plank=plank, tv=tv, ipod=ipod, hover=hover, bucket=bucket, vhs=vhs, rage=rage, brow=brow, record=record, urn=urn)
FLOOR = dict(plank=-1.14, tv=-.77, dab=-1.46, urn=-1.1, jeeves=-1.46, modem=-.52, box=-1.16, hover=-.7)

def render(name, n=760, up=2):
    f = S[name]; ax = np.linspace(-1.62, 1.62, n, dtype=np.float32); X, Y = np.meshgrid(ax, -ax); o = np.stack([X * .82, Y * .82, 0 * X + 5.2], -1).reshape(-1, 3); w = np.stack([X * 1.0, Y * 1.0, 0 * X], -1).reshape(-1, 3); rd = w - o; rd /= ln(rd)[:, None]
    fl = FLOOR.get(name); t = np.full(len(o), 3.0, np.float32); live = np.arange(len(o)); hit = np.zeros(len(o), bool); tone = np.zeros(len(o), np.float32)
    for _ in range(90):
        if not len(live): break
        d, m = f(o[live] + rd[live] * t[live, None]); t[live] += d * .8; h = d < .002; hit[live[h]] = True; tone[live[h]] = m[h]; live = live[~h & (t[live] < 8)]
    I = np.where(hit)[0]; P = o[I] + rd[I] * t[I, None]; e = .003
    N = np.stack([f(P + V(*(e * np.eye(3)[k])))[0] - f(P - V(*(e * np.eye(3)[k])))[0] for k in range(3)], -1); N /= ln(N)[:, None] + 1e-6
    L = V(-.55, .72, .62); L /= np.sqrt(L @ L); sh = np.ones(len(I), np.float32); s = np.full(len(I), .04, np.float32)
    for _ in range(26): d = f(P + N * .01 + L * s[:, None])[0]; sh = np.minimum(sh, np.clip(9 * d / s, 0, 1)); s += np.clip(d, .03, .3)
    ao = np.clip(1 - 2.2 * sum((h - f(P + N * h)[0]) for h in (.06, .14)), 0, 1); dif = np.clip(N @ L, 0, 1) * sh; H = L + V(0, 0, 1); H /= np.sqrt(H @ H); sp = np.clip(N @ H, 0, 1) ** 40 * sh; rim = np.clip(-N @ V(-.7, .1, -.4), 0, 1) * .12
    lum = (.16 + .84 * dif + rim) * (.45 + .55 * ao); ink = 1 - np.clip(lum ** .72 * (1 - .74 * tone[I]) + .55 * sp, 0, 1)
    G = np.zeros(len(o), np.float32); G[I] = np.where(ink < .11, 0, np.clip(ink, 0, 1)); Z = np.zeros(len(o), np.float32); Z[I] = P[:, 2] + .5 * N[:, 1]
    M = hit.astype(np.float32); nn = np.zeros((len(o), 3), np.float32); nn[I] = N
    if fl is not None:   # shadow on the ground
        J = np.where(~hit & (rd[:, 1] < -.0))[0]; tt = (fl - o[J, 1]) / np.minimum(rd[J, 1], -1e-3); Q = o[J] + rd[J] * tt[:, None]; near = np.where((tt < 40) & (np.abs(Q[:, 0]) < 3) & (np.abs(Q[:, 2]) < 3.5))[0]; q = Q[near]; s = np.full(len(q), .03, np.float32); k = np.ones(len(q), np.float32)
        for _ in range(26): d = f(q + L * s[:, None])[0]; k = np.minimum(k, np.clip(10 * d / s, 0, 1)); s += np.clip(d, .03, .3)
        G[J[near]] = np.maximum(0, (1 - k) * .62 * np.clip((1.5 - np.abs(X.reshape(-1)[J[near]])) / .7, 0, 1))
    im = lambda a: np.asarray(Image.fromarray(a.reshape(n, n)).resize((n * up, n * up), Image.BICUBIC)); G, Z, M = im(G), im(Z), im(M); NN = [im(nn[:, k].copy()) for k in range(3)]
    m = n * up; yy, xx = np.mgrid[0:m, 0:m].astype(np.float32); per = m / 118; amp = m * .055
    def lines(u, dark): ph = np.abs(((u / per) % 1) - .5) * 2; return ph < dark
    G = np.clip(G, 0, 1); a = lines(yy + .12 * xx - amp * Z * M, G * .94); b = lines(xx * .8 - .6 * yy + amp * .7 * Z * M, (G - .56) * 1.75); c = G > .965
    ink = a | b | c; dz = np.hypot(*np.gradient(M)); nd = sum(np.hypot(*np.gradient(x)) for x in NN); ink |= (dz > .16) | ((nd > .3) & (M > .5))
    rgba = np.zeros((m, m, 2), np.uint8); rgba[..., 1] = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).resize((m, m))); im = Image.fromarray(rgba, 'LA').resize((1140, 1140), Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp', lossless=False, quality=60, alpha_quality=60, method=6); return name, os.path.getsize(f'{OUT}/{name}.webp') // 1024
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(render, sys.argv[1:] or S): print(*r, 'KB', flush=True)
