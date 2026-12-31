"""Read the current generated exterior in Blender via MCP, without changing its pose."""
def measure_3dair_a320():
    import bpy
    from pathlib import Path
    import json
    from math import tau, atan2, hypot
    from mathutils import Vector
    path = Path.home() / 'Projects/3Dair/.local/inspect/a320-built.json'
    scene = bpy.data.scenes.get('3Dair • A320 exterior')
    if not scene:
        raise RuntimeError('Open the generated A320 exterior in Blender 5.2 before measuring.')
    result = {'axes': ['starboard', 'forward', 'up'], 'units':'metres', 'fans':{}}
    with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
        graph = bpy.context.evaluated_depsgraph_get()
        meshes = [m.evaluated_get(graph) for m in scene.objects if m.type == 'MESH' and m.get('air3dGenerated')]
        assert len(meshes) > 100, 'Incomplete aircraft'
        result['objects'] = len(meshes)
        lo, hi = [float('inf')] * 3, [-float('inf')] * 3
        for mesh in meshes:
            M = mesh.matrix_world
            for v in mesh.data.vertices:
                for i, coord in enumerate(M @ v.co):
                    lo[i] = min(lo[i], coord)
                    hi[i] = max(hi[i], coord)
        result['size'] = [b-a for a,b in zip(lo,hi)]
        for side in ['Port','Starboard']:
            group = [m for m in meshes if m.name.startswith('Rotor') and m.name.endswith('.'+side)]
            pivot = next(m.matrix_world.translation for m in group if m.name=='Rotor.'+side)
            assert all((m.matrix_world.translation-pivot).length < 0.00001 for m in group)
            edge = next(m for m in group if m.name == 'RotorEdge.'+side)
            vertices = [edge.matrix_world @ v.co - pivot for v in edge.data.vertices]
            radius = max(hypot(p.x,p.z) for p in vertices)
            angles = sorted(atan2(p.z,p.x) for p in vertices if hypot(p.x,p.z) > radius - .004)
            blades = sum((a-angles[i-1]) % tau > .08 for i,a in enumerate(angles))
            result['fans'][side] = dict(pivot=list(pivot), members=len(group), radius=radius, blades=blades)
    path.write_text(json.dumps(result, indent=2))
    print('3Dair A320 Blender measurement', json.dumps(result))
measure_3dair_a320()
