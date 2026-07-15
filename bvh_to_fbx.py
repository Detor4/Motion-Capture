"""
Blender ichida ishlaydigan skript: BVH -> FBX (Unity uchun).

Ishlatish:
  tools/blender-4.2.9-linux-x64/blender --background --python bvh_to_fbx.py -- \
      outputs/animation.bvh outputs/animation.fbx
"""

import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
bvh_path, fbx_path = argv[0], argv[1]

# Sahnani tozalash
bpy.ops.wm.read_factory_settings(use_empty=True)

# BVH import (Y up, Z forward — bizning BVH shu koordinatalarda)
bpy.ops.import_anim.bvh(
    filepath=bvh_path,
    axis_forward="-Z",
    axis_up="Y",
    update_scene_fps=True,
    update_scene_duration=True,
    use_fps_scale=False,
    rotate_mode="NATIVE",
)

# FBX export — Unity ga mos sozlamalar
bpy.ops.export_scene.fbx(
    filepath=fbx_path,
    use_selection=False,
    object_types={"ARMATURE"},
    add_leaf_bones=False,
    bake_anim=True,
    bake_anim_use_all_bones=True,
    bake_anim_use_nla_strips=False,
    bake_anim_use_all_actions=False,
    bake_anim_simplify_factor=0.0,
    axis_forward="-Z",
    axis_up="Y",
    global_scale=0.01,       # sm -> m (Unity metrda ishlaydi)
    apply_scale_options="FBX_SCALE_ALL",
)

print(f"FBX saqlandi: {fbx_path}")
