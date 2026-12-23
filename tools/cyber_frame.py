"""The steel frame around the glass, light traced with Blender on a clear ground.  python3 cyber_frame.py out.exr width height cut thickness"""
import bpy, bmesh, math, random, sys
OUT, W, H, CUT, T = sys.argv[1], *map(int, sys.argv[2:6]); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection; K = .01; R = random.Random(4)
def outline(d): # the cut-corner outline, d pixels in from the edge
    q = d*(2-math.sqrt(2)); m = 2+d; c = CUT-q+0; w, h = W, H; return [(m+c, m), (w-m, m), (w-m, h-m-c), (w-m-c, h-m), (m, h-m), (m, m+c)]
def pt(p): return ((p[0]-W/2)*K, (H/2-p[1])*K)
def ring(d0, d1, z0, z1, mat, bev):
    a, b = [pt(p) for p in outline(d0)], [pt(p) for p in outline(d1)]; n = len(a); v = [(*p, z) for z in (z1, z0) for q in (a, b) for p in q]; f = []
    for i in range(n): j = (i+1) % n; f += [(i, j, n+j, n+i), (2*n+i, 3*n+i, 3*n+j, 2*n+j), (i, 2*n+i, 2*n+j, j), (n+i, n+j, 3*n+j, 3*n+i)]
    me = bpy.data.meshes.new("r"); me.from_pydata(v, [], f); me.update(); b_ = bmesh.new(); b_.from_mesh(me); bmesh.ops.recalc_face_normals(b_, faces=b_.faces); b_.to_mesh(me); b_.free(); o = bpy.data.objects.new("r", me); C.objects.link(o); me.materials.append(mat); m = o.modifiers.new("b", "BEVEL"); m.width = bev*K; m.segments = 4; m.limit_method = "ANGLE"; m.angle_limit = math.radians(40); return o
def steel(name, col, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n["Principled BSDF"]; N = n.new; g = N("ShaderNodeNewGeometry")
    def noise(sc, st=(1, 1, 1), det=8, ro=.65): t = N("ShaderNodeTexNoise"); mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = st; l.new(g.outputs["Position"], mp.inputs[0]); l.new(mp.outputs[0], t.inputs["Vector"]); t.inputs["Scale"].default_value = sc; t.inputs["Detail"].default_value = det; t.inputs["Roughness"].default_value = ro; return t.outputs[0]
    def ramp(v, a, b_, c0, c1): r = N("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position, e[1].position = a, b_; e[0].color, e[1].color = (*c0, 1), (*c1, 1); l.new(v, r.inputs[0]); return r.outputs[0]
    def mix(a, b_, f, mode="MIX"): x = N("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = mode; l.new(f, x.inputs[0]); l.new(a, x.inputs[6]); l.new(b_, x.inputs[7]); return x.outputs[2]
    big = noise(1.1); fine = noise(9); c = ramp(big, .35, .68, col, [v*.45 for v in col]); rust = ramp(fine, .60, .72, (0, 0, 0), (1, 1, 1)); where = ramp(big, .52, .62, (0, 0, 0), (1, 1, 1)); both = mix(rust, where, N("ShaderNodeValue").outputs[0], "MULTIPLY"); both.node.inputs[0].default_value = 1
    for k_ in list(both.node.inputs[0].links): l.remove(k_)
    both.node.inputs[0].default_value = 1.; rc = N("ShaderNodeRGB"); rc.outputs[0].default_value = (.085, .042, .022, 1); c = mix(c, rc.outputs[0], both); l.new(c, b.inputs["Base Color"]); b.inputs["Metallic"].default_value = 1
    r = N("ShaderNodeMapRange"); l.new(fine, r.inputs[0]); r.inputs["To Min"].default_value = rough*.65; r.inputs["To Max"].default_value = rough*1.6; l.new(r.outputs[0], b.inputs["Roughness"]); br = noise(26, (.03, 1, 1), 4, .6); bv = noise(26, (1, .03, 1), 4, .6); mx = N("ShaderNodeMath"); mx.operation = "ADD"; l.new(br, mx.inputs[0]); l.new(bv, mx.inputs[1]); bu = N("ShaderNodeBump"); bu.inputs["Strength"].default_value = .16; bu.inputs["Distance"].default_value = .01; l.new(mx.outputs[0], bu.inputs["Height"]); l.new(bu.outputs[0], b.inputs["Normal"]); return m
ST, DK = steel("s", (.40, .415, .43), .34), steel("d", (.035, .037, .04), .5)
ring(0, T, 0, .16, ST, 2.6); ring(T-1, T+2.5, 0, .10, DK, .8)
for x, y in ((W-2-T*1.9, 2+T*.5), (2+T*1.9+0, H-2-T*.5), (2+CUT+T*1.6, 2+T*.5), (W-2-CUT-T*1.6, H-2-T*.5)):
    px, py = pt((x, y))
    for r, z, mt in ((T*.30, .155, DK), (T*.235, .172, ST)): bpy.ops.mesh.primitive_cylinder_add(radius=r*K, depth=.03, location=(px, py, z), vertices=40); o = bpy.context.object; o.data.materials.append(mt); m = o.modifiers.new("b", "BEVEL"); m.width = .5*K; m.segments = 2
    bpy.ops.mesh.primitive_cube_add(size=1, location=(px, py, .185), rotation=(0, 0, R.uniform(0, 3))); o = bpy.context.object; o.scale = (T*.40*K, T*.075*K, .006); o.data.materials.append(DK)
def area(loc, target, size, power, col):
    from mathutils import Vector; L = bpy.data.lights.new("a", "AREA"); L.shape = "RECTANGLE"; L.size, L.size_y = size; L.energy = power; L.color = col; o = bpy.data.objects.new("a", L); C.objects.link(o); o.location = loc; o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
w, h = W*K, H*K
area((-w*.25, h*1.3, 5), (0, 0, 0), (w*.5, 1.2), 330, (.90, .96, 1)); area((w*.3, h*.2, 9), (0, 0, 0), (w*.35, .8), 120, (1, 1, 1)); area((-w*.75, -h*.1, 2.0), (-w*.4, 0, 0), (h*.7, 1), 70, (.10, .75, .85)); area((w*.75, -h*.1, 2.0), (w*.4, 0, 0), (h*.7, 1), 70, (1, .16, .36))
S.world = bpy.data.worlds.new("w"); S.world.use_nodes = True; b = S.world.node_tree.nodes["Background"]; b.inputs[0].default_value = (.10, .115, .125, 1); b.inputs[1].default_value = .6
cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = max(w, h); o = bpy.data.objects.new("c", cam); C.objects.link(o); o.location = (0, 0, 20); S.camera = o
S.render.engine = "CYCLES"; c = S.cycles; c.samples = 72; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; S.render.film_transparent = True; S.view_settings.view_transform = "Raw"; S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, 100
S.render.image_settings.file_format = "OPEN_EXR"; S.render.image_settings.color_mode = "RGBA"; S.render.image_settings.color_depth = "16"; S.render.filepath = OUT; bpy.ops.render.render(write_still=True)
