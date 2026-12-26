# blender -b -P vault.py -- out.glb, then weld, quantize (positions 14 bits, normals 8, uv 12) and gzip it to assets/entrance/door.glbz.
# The blast door of the hall, after the vault door of the website (source/nahor/scenes/vault2.py).
# Metres of js/entrance3d.js: x = x, y = -z, z = y. The front of the leaf lies at y 2.20, the hall is at smaller y.
import bpy, bmesh, sys, math
from mathutils import Matrix
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True); col = bpy.context.scene.collection
def mat(n, c, r, m=0):
    q = bpy.data.materials.new(n); q.use_nodes = True; p = q.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = r; p.inputs['Metallic'].default_value = m; return q
STEEL = mat('steel', (.50, .56, .66), .34, 1); EDGE = mat('machined', (.62, .65, .70), .24, 1); DARK = mat('enamel', (.020, .021, .030), .30); CHROME = mat('chrome', (.80, .82, .86), .12, 1); RED = mat('red', (.42, .008, .014), .25); RUB = mat('rubber', (.012, .012, .013), .75); GLASS = mat('glass', (.5, .03, .03), .08); BRASS = mat('brass', (.62, .40, .16), .24, 1)
def empty(n, p=None, at=(0, 0, 0)):
    o = bpy.data.objects.new(n, None); col.objects.link(o); o.parent = p; o.location = at; return o
def add(fn, m, parent, bevel=0, seg=2):
    bm = bmesh.new(); fn(bm); me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('m', me); col.objects.link(o); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40)
    w = o.modifiers.new('n', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
    o.parent = parent; return o
def box(x0, x1, y0, y1, z0, z1):
    def f(bm):
        r = bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=r['verts']); bmesh.ops.translate(bm, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=r['verts'])
    return f
def cyl(p, r, h, axis='Y', n=40, r2=None):
    def f(bm):
        q = bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h); R = {'Y': Matrix.Rotation(math.pi / 2, 3, 'X'), 'X': Matrix.Rotation(math.pi / 2, 3, 'Y'), 'Z': Matrix.Identity(3)}[axis]; bmesh.ops.rotate(bm, matrix=R, verts=q['verts']); bmesh.ops.translate(bm, vec=p, verts=q['verts'])
    return f
def torus(p, R, r, n=64, k=14):
    def f(bm):
        V = [[bm.verts.new((p[0] + (R + r * math.cos(b)) * math.cos(a), p[1] + r * math.sin(b), p[2] + (R + r * math.cos(b)) * math.sin(a))) for b in [2 * math.pi * j / k for j in range(k)]] for a in [2 * math.pi * i / n for i in range(n)]]
        for i in range(n):
            for j in range(k): bm.faces.new((V[i][j], V[(i + 1) % n][j], V[(i + 1) % n][(j + 1) % k], V[i][(j + 1) % k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return f
def outline(hw, z0, z1, r, n=8):
    P = []
    for cx, cz, a0 in ((hw - r, z0 + r, -90), (hw - r, z1 - r, 0), (-hw + r, z1 - r, 90), (-hw + r, z0 + r, 180)):
        for i in range(n + 1): a = math.radians(a0 + 90 * i / n); P.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return P
def plate(hw, y0, y1, z0, z1, r):
    def f(bm):
        A, B = [[bm.verts.new((x, y, z)) for x, z in outline(hw, z0, z1, r)] for y in (y0, y1)]; n = len(A); bm.faces.new(A); bm.faces.new(B[::-1])
        for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return f
def ring(o, i, y0, y1):      # o, i: outlines (hw, z0, z1, r)
    def f(bm):
        F = [[bm.verts.new((x, y, z)) for x, z in outline(*q)] for y in (y0, y1) for q in (o, i)]; n = len(F[0])
        for k in range(n):
            q = (k + 1) % n
            for a, b in ((0, 1), (1, 3), (3, 2), (2, 0)): bm.faces.new((F[a][k], F[a][q], F[b][q], F[b][k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return f
def rivets(pts, r, m, parent, u=10, v=6, flat=(1, .62, 1)):
    def f(bm):
        for p in pts: q = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r); bmesh.ops.scale(bm, vec=flat, verts=q['verts']); bmesh.ops.translate(bm, vec=p, verts=q['verts'])
    return add(f, m, parent)
rnd = lambda n, r, z, y, off=0: [(r * math.cos(off + 2 * math.pi * i / n), y, z + r * math.sin(off + 2 * math.pi * i / n)) for i in range(n)]

# ---------- the wall behind the painted frame: a seat for the leaf, then narrower and narrower
frame = empty('frame'); Z0 = 1.10
add(ring((2.2, Z0 - .5, 5.2, .1), (1.245, Z0, 4.495, .20), 2.302, 2.50), EDGE, frame, .006)
add(ring((2.2, Z0 - .5, 5.2, .1), (1.165, Z0, 4.415, .17), 2.49, 2.68), STEEL, frame, .010)
add(ring((2.2, Z0 - .5, 5.2, .1), (1.185, Z0, 4.435, .17), 2.482, 2.492), RUB, frame)
add(ring((2.2, Z0 - .5, 5.2, .1), (1.105, Z0, 4.355, .15), 2.67, 3.22), STEEL, frame, .012)
add(ring((2.2, Z0 - .5, 5.2, .1), (1.085, Z0, 4.335, .15), 3.12, 3.26), EDGE, frame, .010)
rivets([(s * 1.103, y, 1.42 + .30 * i) for s in (-1, 1) for y in (2.80, 3.02) for i in range(10)], .020, CHROME, frame, flat=(.6, 1, 1))
BZ = (1.62, 2.10, 2.82, 3.40, 4.02)
for z in BZ: add(cyl((-1.243, 2.375, z), .066, .012, 'X', 24), RUB, frame); add(torus((0, 0, 0), .068, .008, 28, 8), BRASS, frame).matrix_local = Matrix.Translation((-1.243, 2.375, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')

# ---------- the leaf
HX, HY = 1.300, 2.150; hinge = empty('hinge', None, (HX, HY, 0)); leaf = empty('leaf', hinge, (-HX, -HY, 0))
add(plate(1.225, 2.200, 2.470, 1.215, 4.470, .185), DARK, leaf, .016, 3)
add(plate(1.2265, 2.245, 2.455, 1.2135, 4.4715, .185), EDGE, leaf, .006)
add(plate(1.145, 2.470, 2.650, 1.295, 4.390, .150), EDGE, leaf, .022, 3); add(plate(1.085, 2.650, 2.745, 1.355, 4.330, .130), STEEL, leaf, .020, 3)
add(ring((1.200, 1.240, 4.445, .17), (1.140, 1.300, 4.385, .15), 2.464, 2.486), RUB, leaf, .003)
# the far side: ribs, a round cover with its own bolts, the bars that lead to the edge
for x in (-.72, 0, .72): add(box(x - .045, x + .045, 2.74, 2.785, 1.50, 4.19), DARK, leaf, .010)
for z in (1.62, 2.82, 4.02): add(box(-1.0, 1.0, 2.74, 2.772, z - .045, z + .045), DARK, leaf, .010)
add(cyl((0, 2.79, 2.34), .30, .07), STEEL, leaf, .012); add(cyl((0, 2.83, 2.34), .16, .05), CHROME, leaf, .010); rivets(rnd(10, .245, 2.34, 2.828), .018, CHROME, leaf)
add(torus((0, 2.76, 3.18), .235, .034), CHROME, leaf); add(cyl((0, 2.752, 3.18), .19, .02), GLASS, leaf)
rivets([(s * 1.00, 2.748, 1.46 + .273 * i) for s in (-1, 1) for i in range(11)], .017, CHROME, leaf)
# the front, where the painted door had its parts
add(plate(1.030, 2.180, 2.205, 1.410, 4.270, .055), DARK, leaf, .010)
for z0, z1 in ((3.45, 3.585), (1.58, 1.71)): add(box(-1.03, 1.03, 2.135, 2.190, z0, z1), DARK, leaf, .009); rivets([(-.915 + .166 * i, 2.133, (z0 + z1) / 2) for i in range(12)], .0125, CHROME, leaf)
P = [(-1.0 + .1818 * i, 2.198, z) for i in range(12) for z in (4.372, 1.312)] + [(s * 1.125, 2.198, 1.44 + .178 * i) for i in range(17) for s in (-1, 1)]; rivets(P, .0165, CHROME, leaf)
PZ = 3.180
add(cyl((0, 2.165, PZ), .335, .05, n=64), DARK, leaf, .010, 3); rivets(rnd(10, .290, PZ, 2.138, .314), .0165, CHROME, leaf)
add(torus((0, 2.138, PZ), .222, .036, 72, 18), CHROME, leaf); add(torus((0, 2.150, PZ), .186, .014, 64, 10), STEEL, leaf); add(cyl((0, 2.138, PZ), .186, .012, n=48), GLASS, leaf)
for x in (-.068, .068): add(cyl((x, 2.122, PZ), .0085, .346, 'Z', 14), CHROME, leaf)
add(cyl((0, 2.165, 2.340), .300, .05, n=64), DARK, leaf, .012, 3); add(cyl((0, 2.135, 2.340), .205, .04, n=56), STEEL, leaf, .010); rivets(rnd(8, .252, 2.340, 2.138, .39), .0165, CHROME, leaf); add(cyl((0, 2.090, 2.340), .145, .09, r2=.115, n=48), CHROME, leaf, .010, 3)
for x in (-.955, -.535, .535, .955): add(box(x - .047, x + .047, 2.085, 2.190, 2.135, 2.550), DARK, leaf, .010)
# dogs on the free side, straps on the hinge side
for z in (3.985, 2.820, 1.890): add(box(-1.375, -1.150, 2.105, 2.205, z - .10, z + .10), STEEL, leaf, .014, 3); rivets([(-1.195, 2.103, z + q) for q in (-.055, .055)], .015, CHROME, leaf)
for z in (3.985, 2.820, 1.885):
    add(cyl((HX, HY, z), .068, .32, 'Z'), CHROME, leaf, .008); add(box(1.02, HX, 2.120, 2.205, z - .115, z + .115), STEEL, leaf, .012, 3); rivets([(1.07 + .075 * i, 2.118, z + q) for i in range(2) for q in (-.07, .07)], .015, CHROME, leaf)
    add(box(HX, 1.385 if z > 2 else 1.33, 2.165, 2.305, z - .158, z + .158), STEEL, frame, .012, 3)
    for q in (-.055, .055): add(cyl((HX, HY, z + q), .0695, .005, 'Z'), RUB, leaf)
# what moves on the leaf: rods in front, bolts in the edge, the wheel
for n, s in (('rodsL', -1), ('rodsR', 1)):
    g = empty(n, leaf)
    for z in (2.474, 2.210): add(cyl((s * .70, 2.130, z), .0285, .92, 'X', 24), CHROME, g, .006); add(cyl((s * 1.135, 2.130, z), .036, .05, 'X', 24), STEEL, g, .006)
bolts = empty('bolts', leaf)
for z in BZ: add(cyl((-1.215, 2.350, z), .052, .30, 'X', 32), CHROME, bolts, .016, 3); add(cyl((-1.2275, 2.350, z), .074, .016, 'X', 32), BRASS, leaf, .004)
wheel = empty('wheel', leaf, (0, 1.990, 2.340))
add(torus((0, 0, 0), .385, .031, 80, 16), RED, wheel); add(cyl((0, 0, 0), .070, .10), CHROME, wheel, .012, 3); add(cyl((0, -.055, 0), .040, .030), RED, wheel, .008); add(cyl((0, .07, 0), .036, .12), CHROME, wheel)
for i in range(4):
    def spoke(bm, a=math.pi / 2 * i + math.pi / 4):
        q = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=.024, radius2=.018, depth=.33); bmesh.ops.translate(bm, vec=(0, 0, .215), verts=q['verts']); bmesh.ops.rotate(bm, matrix=Matrix.Rotation(a, 3, 'Y'), verts=q['verts'])
    add(spoke, RED, wheel)

# one mesh for every material of every moving part; a map that lies on every side one metre wide
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); groups = {}
for o in [o for o in col.objects if o.type == 'MESH']:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_local); groups.setdefault((o.parent, me.materials[0]), []).append(me)
for o in [o for o in col.objects if o.type == 'MESH']: bpy.data.objects.remove(o)
tris = 0
for (parent, m), list_ in groups.items():
    os = [bpy.data.objects.new('p', me) for me in list_]
    for o in os: col.objects.link(o)
    with bpy.context.temp_override(active_object=os[0], object=os[0], selected_objects=os, selected_editable_objects=os): bpy.ops.object.join()
    o = os[0]; o.name = f'{parent.name}-{m.name}'; me = o.data; uv = me.uv_layers.new(name='uv') if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        a = [abs(v) for v in p.normal]; i = a.index(max(a)); u, v = ((1, 2), (0, 2), (0, 1))[i]
        for l in p.loop_indices: c = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (c[u] * .1 + .4, c[v] * .1 + .4)      # js/vault.js repeats the picture 8 times
    o.parent = parent; me.calc_loop_triangles(); tris += len(me.loop_triangles)
print('TRIS', tris, 'MESHES', len(groups))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_tangents=False)
