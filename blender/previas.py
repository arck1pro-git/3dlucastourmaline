# Renders rapidos de conferencia: blender -b blender/tourmaline.blend --python blender/previas.py
import bpy, os, math
from mathutils import Vector, Matrix
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = os.path.join(RAIZ, 'saida', 'previas'); os.makedirs(D, exist_ok=True)
s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE_NEXT'; s.eevee.taa_render_samples = 24
s.render.resolution_x, s.render.resolution_y = 1000, 1000; cam = s.camera
COL = Matrix.Translation((7.1, .2, 0)) @ Matrix.Rotation(math.radians(60), 4, 'Z')
def foto(nome, pos, alvo, lente=35, predio=True):
    p, a = Vector(pos), Vector(alvo)
    if predio: p, a = COL @ p, COL @ a
    cam.location = p; cam.rotation_euler = (a - p).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lente
    s.render.filepath = os.path.join(D, nome); bpy.ops.render.render(write_still=True)
# nos eixos do predio a frente (rua) fica em +Y
foto('frente.png', (-40, 170, 60), (0, 0, 50)); foto('fundos.png', (70, -140, 70), (0, 0, 48))
foto('longe.png', (-500, -900, 330), (100, 300, 0), 28); foto('podio.png', (-18, 62, 22), (0, 10, 10)); foto('aerea.png', (-210, 210, 190), (0, 0, 30))
for c in ('Torre', 'Bairro'): bpy.data.collections[c].hide_render = True
for o in bpy.data.collections['Pavimentos'].objects: o.hide_render = not o.name.startswith('pav14')
foto('planta14.png', (0, 8, 42.7 + 20), (0, 6, 42.7), 35)
for o in bpy.data.collections['Pavimentos'].objects: o.hide_render = not o.name.startswith('pav15')
foto('planta15.png', (0, 14, 46 + 34), (0, 2, 46), 35)
