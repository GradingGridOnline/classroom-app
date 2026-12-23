"""The Cyberpunk wall as a real 3D scene, light traced with Blender (pip install bpy).  python3 cyber_scene.py out.exr [width] [samples]"""
import bpy, math, random, sys
OUT, W, SPP = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 2400, int(sys.argv[3]) if len(sys.argv) > 3 else 96
R = random.Random(8); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection
M = .006; X = lambda p: (p-1200)*M; Z = lambda p: 7.53-p*M          # picture pixels (2400 x 1500) to meters on the wall
def new(name, me, mat, bevel=0, seg=2):
    o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.append(mat)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"
    return o
def box(x0, x1, y0, y1, z0, z1, mat, bevel=.006, seg=2):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]; f = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]; me = bpy.data.meshes.new("box"); me.from_pydata(v, [], f); me.update(); return new("box", me, mat, bevel, seg)
def prism(p, y0, y1, mat, bevel=.012): # outline in x,z pushed out from y1 to y0
    n = len(p); v = [(x, y0, z) for x, z in p]+[(x, y1, z) for x, z in p]; f = [tuple(range(n)), tuple(range(2*n-1, n-1, -1))]+[(i, i+n, (i+1) % n+n, (i+1) % n) for i in range(n)]; me = bpy.data.meshes.new("prism"); me.from_pydata(v, [], f); me.update()
    import bmesh; b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); return new("prism", me, mat, bevel)
def tube(p, r, mat, round_=.05, smooth=False):
    cu = bpy.data.curves.new("c", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 5; cu.use_fill_caps = True; cu.resolution_u = 14
    if smooth: s = cu.splines.new("NURBS"); s.points.add(len(p)-1); [setattr(s.points[i], "co", (*q, 1)) for i, q in enumerate(p)]; s.use_endpoint_u = True; s.order_u = 4
    else: # straight runs with small bends
        q = [p[0]]
        for a, b, c in zip(p, p[1:], p[2:]):
            la, lc = math.dist(a, b), math.dist(c, b); k = min(round_, la*.45, lc*.45); A = [b[i]+(a[i]-b[i])*k/la for i in range(3)]; B = [b[i]+(c[i]-b[i])*k/lc for i in range(3)]; q += [tuple((1-t)**2*A[i]+2*t*(1-t)*b[i]+t*t*B[i] for i in range(3)) for t in (0, .2, .4, .6, .8, 1)]
        q.append(p[-1]); s = cu.splines.new("POLY"); s.points.add(len(q)-1); [setattr(s.points[i], "co", (*u, 1)) for i, u in enumerate(q)]
    o = bpy.data.objects.new("c", cu); C.objects.link(o); cu.materials.append(mat); return o
def nt(name): m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; return m, t.nodes, t.links, t.nodes["Principled BSDF"]
def concrete(name, base, wet=False, scale=1.):
    m, n, l, b = nt(name); N = n.new; geo = N("ShaderNodeNewGeometry"); oi = N("ShaderNodeObjectInfo"); add = N("ShaderNodeVectorMath"); add.operation = "ADD"; mulr = N("ShaderNodeVectorMath"); mulr.operation = "SCALE"; mulr.inputs[3].default_value = 7.; comb = N("ShaderNodeCombineXYZ"); l.new(oi.outputs["Random"], comb.inputs[0]); l.new(oi.outputs["Random"], comb.inputs[2]); l.new(comb.outputs[0], mulr.inputs[0]); l.new(geo.outputs["Position"], add.inputs[0]); l.new(mulr.outputs[0], add.inputs[1])
    P = add.outputs[0] if not wet else geo.outputs["Position"]
    def noise(sc, det=8, rough=.6, stretch=None, dist=0.):
        t = N("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = sc*scale; t.inputs["Detail"].default_value = det; t.inputs["Roughness"].default_value = rough; t.inputs["Distortion"].default_value = dist; src = P
        if stretch: mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch; l.new(P, mp.inputs[0]); src = mp.outputs[0]
        l.new(src, t.inputs["Vector"]); return t.outputs[0]
    def ramp(v, a, b_, c0=(0,0,0,1), c1=(1,1,1,1)): r = N("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position, e[1].position = a, b_; e[0].color, e[1].color = c0, c1; l.new(v, r.inputs[0]); return r.outputs[0]
    def mix(a, b_, f, mode="MIX"):
        x = N("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = mode; (l.new(f, x.inputs[0]) if hasattr(f, "links") else setattr(x.inputs[0], "default_value", f)); [l.new(v, x.inputs[i]) if hasattr(v, "links") else setattr(x.inputs[i], "default_value", v) for i, v in ((6, a), (7, b_))]; return x.outputs[2]
    k = lambda v, t=(1, 1, 1): (base*v*t[0], base*v*t[1], base*v*t[2], 1)
    big, mid, fine = noise(.55, 9, .62, dist=.4), noise(2.6, 10, .66), noise(22, 8, .7); col = mix(k(.42, (1, .97, .92)), k(1.55, (1, .995, .97)), ramp(big, .34, .66)); col = mix(col, k(.55, (1, .97, .92)), ramp(mid, .50, .70)); col = mix(col, k(1.5), ramp(fine, .56, .80), "MIX") if False else col
    runs = noise(1.5, 7, .62, (3.4, 1, .16), .15); runs2 = noise(5., 6, .6, (3., 1, .10), .1); col = mix(col, k(.16, (1, .93, .84)), ramp(runs, .52, .70)); col = mix(col, k(2.1, (1, 1, .98)), ramp(runs2, .62, .76)) ; speck = noise(95, 4, .6); col = mix(col, k(.45), ramp(speck, .63, .72))
    rust = noise(1.1, 8, .7, (2.2, 1, .28), .3); col = mix(col, (.115, .052, .026, 1), ramp(rust, .63, .80)); bv = N("ShaderNodeBevel"); bv.samples = 4; bv.inputs[0].default_value = .035; dt = N("ShaderNodeVectorMath"); dt.operation = "DOT_PRODUCT"; l.new(bv.outputs[0], dt.inputs[0]); l.new(geo.outputs["Normal"], dt.inputs[1]); ed = ramp(dt.outputs["Value"], .80, .985, (1,)*3+(1,), (0, 0, 0, 1)); worn = mix((0, 0, 0, 1), ed, ramp(noise(9, 8, .72), .47, .56)); col = mix(col, k(2.3, (1, .97, .92)), worn)
    l.new(col, b.inputs["Base Color"])
    h = N("ShaderNodeMath"); h.operation = "MULTIPLY_ADD"; vor = N("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 34*scale; l.new(P, vor.inputs["Vector"]); pits = ramp(vor.outputs["Distance"], .02, .14); clump = ramp(noise(1.8, 4, .5), .50, .62); pit = mix((1, 1, 1, 1), pits, clump)
    bw = lambda v: v; h1 = mix(mid, fine, .35); h2 = mix(h1, pit, .45, "MULTIPLY"); bu = N("ShaderNodeBump"); bu.inputs["Strength"].default_value = .8; bu.inputs["Distance"].default_value = .022; l.new(h2, bu.inputs["Height"]); l.new(bu.outputs[0], b.inputs["Normal"])
    if wet:
        pud = noise(.42, 7, .55, dist=.5); r = ramp(pud, .50, .62, (.03,)*3+(1,), (.34,)*3+(1,)); l.new(r, b.inputs["Roughness"]); dark = mix((.35, .35, .36, 1), (1, 1, 1, 1), ramp(pud, .42, .60)); c2 = mix(col, dark, 1., "MULTIPLY"); l.new(c2, b.inputs["Base Color"]); st = ramp(pud, .46, .60, (.03,)*3+(1,), (.5,)*3+(1,)); l.new(st, bu.inputs["Strength"]); b.inputs["Coat Weight"].default_value = .8; b.inputs["Coat Roughness"].default_value = .06
    else: l.new(ramp(runs, .5, .75, (.86,)*3+(1,), (.40,)*3+(1,)), b.inputs["Roughness"])
    return m
def metal(name, col, rough, met=1., dirt=.5):
    m, n, l, b = nt(name); t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 6; t.inputs["Detail"].default_value = 9; t.inputs["Roughness"].default_value = .68; g = n.new("ShaderNodeNewGeometry"); l.new(g.outputs["Position"], t.inputs["Vector"]); r = n.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .42, .66; r.color_ramp.elements[0].color = (*col, 1); r.color_ramp.elements[1].color = (col[0]*(1-dirt)+.05*dirt, col[1]*(1-dirt)+.028*dirt, col[2]*(1-dirt)+.016*dirt, 1); l.new(t.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs["Base Color"]); b.inputs["Metallic"].default_value = met
    q = n.new("ShaderNodeMapRange"); q.inputs["To Min"].default_value = rough*.7; q.inputs["To Max"].default_value = min(1, rough*1.7); l.new(t.outputs[0], q.inputs[0]); l.new(q.outputs[0], b.inputs["Roughness"]); bu = n.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = .12; bu.inputs["Distance"].default_value = .004; l.new(t.outputs[0], bu.inputs["Height"]); l.new(bu.outputs[0], b.inputs["Normal"]); return m
def glow(name, col, s): m, n, l, b = nt(name); b.inputs["Base Color"].default_value = (0, 0, 0, 1); b.inputs["Emission Color"].default_value = (*col, 1); b.inputs["Emission Strength"].default_value = s; return m
CON, CON2, CON3, FLOOR = concrete("wall", .155), concrete("column", .125), concrete("beam", .105), concrete("floor", .10, True)
STEEL, DARK, RUB, PIPE, PAINT = metal("steel", (.30, .31, .32), .42), metal("dark", (.055, .058, .062), .55, .8), metal("rubber", (.012, .012, .013), .55, 0., .15), metal("pipe", (.16, .165, .17), .38, 1., .6), metal("paint", (.10, .11, .115), .5, .15, .55)
CY, PK, CO = (.06, .72, .86), (1., .065, .27), (1., .17, .055); GC, GP, GO = glow("cyan", CY, 34), glow("pink", PK, 36), glow("coral", CO, 32); LC, LO = glow("lampc", CY, 9), glow("lampo", CO, 9); TC, TP = glow("tracec", CY, 11), glow("tracep", PK, 12)
# ---- the wall: cast panels with real gaps
box(-12, 12, .10, .5, -.2, 9, DARK, 0); rows = [-.2, 1.42, 3.33, 5.55, 9.]; cols = [[-9, -5.0, 0., 5.0, 9], [-9, -3.0, 1.55, 5.2, 9], [-9, -4.8, -.5, 3.4, 9], [-9, -4.05, 0., 4.05, 9]]
for (z0, z1), cs in zip(zip(rows, rows[1:]), cols):
    for x0, x1 in zip(cs, cs[1:]):
        d = R.uniform(-.012, .012); box(x0+.008, x1-.008, d, .12, z0+.008, z1-.008, CON, .012, 3)
        for hx in (x0+.38, x1-.38):
            for hz in (z0+.36, z1-.36):
                if abs(hx) < 7.5 and hz < 7.6: me = bpy.data.meshes.new("h"); import bmesh; b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=24, radius1=.030, radius2=.022, depth=.03); b.to_mesh(me); b.free(); o = new("h", me, DARK); o.rotation_euler = (math.pi/2, 0, 0); o.location = (hx, d-.0005+.013, hz)
# ---- the beam across the top, with a lamp slot under it
prism([(-9, 7.02), (-5.1, 7.02), (-4.75, 6.86), (4.75, 6.86), (5.1, 7.02), (9, 7.02), (9, 9), (-9, 9)], -.62, .1, CON3, .02)
for s in (-1, 1): tube([(s*.7, -.30, 6.845), (s*3.9, -.30, 6.845)], .012, TC if s < 0 else TP); box(min(s*.6, s*4.0), max(s*.6, s*4.0), -.335, -.265, 6.85, 6.875, DARK, .003)
def traces(s, mat):
    for i, (a, bb, u) in enumerate(((3.35, .42, 0), (3.05, .55, 1), (3.55, .75, 2), (2.6, .9, 3))):
        z = 7.40-i*.085; p = [(s*a, z), (s*(2.45-i*.035), z), (s*(2.22-i*.035), z-.20), (s*(1.72+i*.035), z-.20), (s*(1.49+i*.035), z), (s*bb, z)]; tube([(x, -.655, zz) for x, zz in p], .0095, mat, .03)
        for e in (p[0], p[-1]): box(e[0]-.022, e[0]+.022, -.675, -.62, e[1]-.022, e[1]+.022, STEEL, .004)
traces(-1, TC); traces(1, TP)
# ---- large tubes in steel channels
def sign(p, mat, y=0., r=.030):
    q = [(X(a), Z(b)) for a, b in p]
    for (x0, z0), (x1, z1) in zip(q, q[1:]):
        L = math.hypot(x1-x0, z1-z0); me = bpy.data.meshes.new("ch"); w, d = .075, .055; v = []; F = []
        prof = [(-w, 0), (-w, -d), (-w+.008, -d), (-w+.008, -.008), (w-.008, -.008), (w-.008, -d), (w, -d), (w, 0)]; n = len(prof)
        for t in (-.030, L+.030): v += [(t, b_, a_) for a_, b_ in prof]
        F = [(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]; me.from_pydata(v, [], F); me.update(); o = new("ch", me, STEEL, .003); o.location = (x0, y-.016, z0); o.rotation_euler = (0, -math.atan2(z1-z0, x1-x0), 0)
        k = max(1, int(L/.7))
        for i in range(k): t = (i+.5)/k; tube([(x0+(x1-x0)*t-.0, y-.016, z0+(z1-z0)*t), (x0+(x1-x0)*t, y-.062, z0+(z1-z0)*t)], .008, DARK)
    tube([(a, y-.060, b_) for a, b_ in q], r, mat, .10)
sign([(640, 180), (500, 320), (500, 620), (590, 710), (590, 930)], GC); sign([(1760, 180), (1900, 320), (1900, 620), (1810, 710), (1810, 930)], GP)
# ---- columns with services
for s, G in ((-1, GP), (1, GO)):
    bx = lambda a, b, *r: box(min(s*(a-.38), s*(b-.38)), max(s*(a-.38), s*(b-.38)), *r); Y = -1.5
    bx(5.02, 9, Y, .1, 1.02, 9, CON2, .03, 3) if False else None
    for z0, z1 in ((.86, 2.55), (2.565, 4.9), (4.915, 7.0), (7.015, 9)): bx(5.02, 5.62, Y, .1, z0, z1, CON2, .022, 3)
    for z0, z1 in ((.86, 3.3), (3.315, 6.1), (6.115, 9)): bx(5.62+.40, 9, Y-.06, .1, z0, z1, CON2, .022, 3)
    bx(5.60, 6.04, Y+.20, .1, .86, 9, DARK, 0)
    prism([(s*(4.72-.38), 0), (s*(4.72-.38), .62), (s*(4.98-.38), .88), (s*9, .88), (s*9, 0)], Y-.22, .1, CON3, .02)
    # the pair of tubes, in the slot between the two halves of the column
    for x in (5.735, 5.905):
        tube([(s*(x-.38), Y+.03, 2.55), (s*(x-.38), Y+.03, 5.55)], .024, G)
        for z in (2.5, 5.6): tube([(s*(x-.38), Y+.03, z-.06), (s*(x-.38), Y+.03, z+.06)], .034, DARK)
    for i in range(9): z = 2.62+i*.357; tube([(s*(5.61-.38), Y-.02, z), (s*(6.03-.38), Y-.02, z)], .009, STEEL)
    bx(5.62, 6.02, Y-.03, Y+.2, 5.66, 5.80, STEEL, .008); bx(5.62, 6.02, Y-.03, Y+.2, 2.30, 2.44, STEEL, .008)
    # pipes, boxes, vents and lamps on the outer half
    for i, (x, r) in enumerate(((6.16, .045), (6.29, .03), (6.38, .03), (6.60, .065))):
        tube([(s*(x-.38), Y-.06-r-.015, .88), (s*(x-.38), Y-.06-r-.015, 9)], r, PIPE)
        for z in (1.5, 2.9, 4.3, 5.7, 7.1): bx(x-r-.02, x+r+.02, Y-.06-r*1.1-.02, Y-.06, z, z+.05, STEEL, .004)
    for i in range(11):
        w, hh, d = R.uniform(.16, .46), R.uniform(.18, .62), R.uniform(.08, .24); x, z = R.uniform(6.12, 7.0-w*.3), 1.0+i*.56+R.uniform(-.1, .1); mt = R.choice((PAINT, DARK, STEEL)); bx(x, x+w, Y-.10-d-.07, Y-.10, z, z+hh, mt, .012, 3)
        if hh > .3:
            for j in range(int(hh/.045)-3): bx(x+.03, x+w-.03, Y-.10-d-.078, Y-.10-d-.066, z+.06+j*.045, z+.082+j*.045, DARK, .002)
        if i % 3 == 0: bx(x+.03, x+.075, Y-.10-d-.085, Y-.10-d-.06, z+hh-.045, z+hh-.030, LC if i % 2 else LO, .001)
    # small angled light at the foot
    q = [(5.95, 1.62), (5.42, 1.62), (5.14, 1.32), (5.14, 1.02)]; tube([(s*(a-.38), Y-.075 if a < 5.7 else Y-.13, b_) for a, b_ in q], .026, GC, .08)
    for a, b_ in ((5.75, 1.62), (5.14, 1.14)): bx(a-.03, a+.03, Y-.09, Y, b_-.05, b_+.05, STEEL, .004)
    # slack cables from the column to the beam
    for j in range(5): a = 6.3-j*.16; e = R.uniform(2.9, 4.5); sag = R.uniform(.5, 1.15); z0 = R.uniform(6.6, 7.3); tube([(s*(a-.38), Y-.16, z0), (s*(a*.7+e*.3-.26), -1.25, z0-sag*.8), (s*(a*.35+e*.65-.13), -.95, z0-sag), (s*e, -.66, 7.25+R.uniform(0, .25))], R.uniform(.011, .021), RUB, smooth=True)
# ---- wet floor, a low plinth, a few things on the ground
me = bpy.data.meshes.new("fl"); me.from_pydata([(-14, -13, 0), (14, -13, 0), (14, .2, 0), (-14, .2, 0)], [], [(0, 1, 2, 3)]); new("fl", me, FLOOR)
prism([(-2.75, 0), (-2.75, .50), (-2.35, .90), (2.35, .90), (2.75, .50), (2.75, 0)], -.34, .1, CON3, .02)
for x in (-1.6, 1.6): tube([(x-.5, -.36, .52), (x+.5, -.36, .52)], .010, TC if x < 0 else TP)
# ---- light: a dim skylight from the upper left, a weak fill, dark surroundings
def area(loc, rot, size, power, col): L = bpy.data.lights.new("a", "AREA"); L.shape = "RECTANGLE"; L.size, L.size_y = size; L.energy = power; L.color = col; o = bpy.data.objects.new("a", L); C.objects.link(o); o.location = loc; o.rotation_euler = [math.radians(r) for r in rot]; o.visible_camera = False
area((-4.6, -4.2, 11.5), (22, -21, 0), (3.4, 1.4), 1250, (.86, .94, 1.)); area((3, -13, 6), (68, 0, 8), (10, 5), 95, (.80, .90, 1.))
S.world = bpy.data.worlds.new("w"); S.world.use_nodes = True; bg = S.world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.045, .055, .065, 1); bg.inputs[1].default_value = .5
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); C.objects.link(co); co.location = (0, -14, 3.03); co.rotation_euler = (math.pi/2, 0, 0); cam.sensor_width = 36; cam.lens = 36*14/14.4; S.camera = co
S.render.engine = "CYCLES"; c = S.cycles; c.device = "CPU"; c.samples = SPP; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.max_bounces = 7; c.diffuse_bounces = 3; c.glossy_bounces = 4; c.sample_clamp_indirect = 6; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, int(W*.625), 100; S.view_layers[0].use_pass_z = True; S.view_settings.view_transform = "Raw"
S.render.image_settings.file_format = "OPEN_EXR"; S.render.image_settings.color_depth = "16"; S.render.filepath = OUT; bpy.ops.render.render(write_still=True)
