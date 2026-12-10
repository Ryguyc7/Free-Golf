from pathlib import Path
import math
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
target = root / 'public/models/gentleman-golfer'
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(target / 'gentleman-golfer.glb'))
character = list(bpy.context.scene.objects)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 16
scene.cycles.use_denoising = True
scene.render.resolution_x = 960
scene.render.resolution_y = 960
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.world.color = (.55, .48, .46)
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.78, .72, .70, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .65
scene.view_settings.view_transform = 'AgX'

collection = bpy.data.collections.new('Studio · preview only')
scene.collection.children.link(collection)
def studio_object(obj):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection.objects.link(obj)

bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -.018))
ground = bpy.context.object
ground.name = 'Studio ground'
studio_object(ground)
material = bpy.data.materials.new('Warm studio backdrop')
material.diffuse_color = (.83, .77, .75, 1)
material.use_nodes = True
material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.83, .77, .75, 1)
material.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
ground.data.materials.append(material)

def area(name, location, energy, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = energy
    data.shape = 'DISK'
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector((0, 0, 1.2)) - obj.location).to_track_quat('-Z', 'Y').to_euler()

area('Large soft key', (-3, -4, 5), 450, 4, (1, .88, .75))
area('Soft front fill', (3, -2, 3), 160, 3, (.79, .86, 1))
area('Warm edge light', (2, 3, 4), 330, 3, (1, .95, .86))
camera_data = bpy.data.cameras.new('Character preview camera')
camera_data.type = 'ORTHO'
camera_data.ortho_scale = 3.15
camera = bpy.data.objects.new('Character preview camera', camera_data)
collection.objects.link(camera)
scene.camera = camera
def set_view(angle):
    camera.location = (7 * math.sin(angle), -7 * math.cos(angle), 2.65)
    camera.rotation_euler = (Vector((0, 0, 1.27)) - camera.location).to_track_quat('-Z', 'Y').to_euler()

for name, angle in [('front', 0), ('three-quarter', math.pi / 5), ('side', math.pi / 2), ('back', math.pi)]:
    set_view(angle)
    scene.render.filepath = str(target / f'{name}.png')
    bpy.ops.render.render(write_still=True)
set_view(math.pi / 5)
bpy.ops.object.select_all(action='DESELECT')
for obj in character:
    obj.select_set(True)
if character:
    bpy.context.view_layer.objects.active = character[0]
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(target / 'gentleman-golfer.blend'))
print('Saved editable Blender file and four character renders.')
