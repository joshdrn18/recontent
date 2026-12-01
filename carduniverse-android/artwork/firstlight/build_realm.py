"""Generate the original Firstlight environments and their glTF exports."""
import argparse
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.noise import fractal

ROOT = Path(__file__).parent
TAU = math.tau
parser = argparse.ArgumentParser()
parser.add_argument('output', type=Path)
parser.add_argument('scene', choices=['gate', 'arena', 'tower'])
parser.add_argument('--preview', action='store_true')
opts = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
opts.output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(2207)
material_objects = defaultdict(list)


def material(name, color, roughness, metal=0, texture=None, emission=0, normal_scale=.73):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    if texture:
        image = tree.nodes.new('ShaderNodeTexImage')
        image.image = bpy.data.images.load(str(ROOT / (texture+'.png')), check_existing=True)
        tree.links.new(image.outputs['Color'], shader.inputs['Base Color'])
        normal = tree.nodes.new('ShaderNodeTexImage')
        normal.image = bpy.data.images.load(str(ROOT / (texture+'_normal.png')), check_existing=True)
        normal.image.colorspace_settings.name = 'Non-Color'
        bump = tree.nodes.new('ShaderNodeNormalMap')
        bump.inputs['Strength'].default_value = normal_scale
        tree.links.new(normal.outputs['Color'], bump.inputs['Color'])
        tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    if emission:
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = emission
    return mat


STONE = material('Weathered granite', (.33, .33, .36), .81, texture='blue_stone')
TRIM = material('Carved limestone', (.46, .43, .38), .68, texture='limestone')
BASALT = material('Basalt', (.19, .19, .2), .91, texture='basalt')
BRONZE = material('Weathered bronze', (.51, .33, .17), .43, .71, 'bronze')
LAND = material('Glacial bedrock', (.16, .19, .23), .95, texture='blue_stone')
TEAL = material('Aether glass', (.06, .56, .63), .24, .25, emission=2.6)
AMBER = material('Lantern light', (.82, .35, .105), .32, emission=3.7)
VESSEL = material('Polished obsidian', (.08, .10, .15), .36, .44)


def finish(obj, mat, grain=1.9, variation=.12):
    mesh = obj.data
    mesh.materials.append(mat)
    uv = mesh.uv_layers.new(name='Stone UV') if not mesh.uv_layers else mesh.uv_layers[0]
    tint = mesh.color_attributes.new(name='Weathering', type='FLOAT_COLOR', domain='CORNER')
    tone = rng.uniform(1-variation, 1)
    offset = rng.random()
    for polygon in mesh.polygons:
        face = max(range(3), key=lambda k: abs(polygon.normal[k]))
        axes = ((1, 2), (0, 2), (0, 1))[face]
        for index in polygon.loop_indices:
            vertex = obj.matrix_world @ mesh.vertices[mesh.loops[index].vertex_index].co
            uv.data[index].uv = (vertex[axes[0]] / grain + offset, vertex[axes[1]] / grain)
            tint.data[index].color = (tone, tone, tone, 1)
    material_objects[mat].append(obj)


def block(x, y, z, w, d, h, mat=STONE, bevel=.024, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=(0, 0, angle))
    obj = bpy.context.object
    obj.dimensions = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new('Chipped edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
    finish(obj, mat)
    return obj


def polygon(name, vertices, faces, mat=STONE):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    finish(obj, mat)
    return obj


def drum(x, y, z, top, bottom, height, mat=STONE, sides=24, bevel=.028):
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=bottom, radius2=top, depth=height,
                                  location=(x,y,z))
    obj = bpy.context.object
    if bevel:
        mod = obj.modifiers.new('Worked edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 1
    finish(obj, mat)
    return obj


def curved_wedge(name, x, y, mid, a, b, inner, outer, depth, mat, rotation=0):
    bounds = [(a, inner), (a, outer), (b, outer), (b, inner)]
    vertices = [(x+math.cos(t)*r, y+dy, mid+math.sin(t)*r) for dy in [-depth*.5, depth*.5] for t,r in bounds]
    if rotation:
        c,s=math.cos(rotation),math.sin(rotation)
        vertices=[(x+(vx-x)*c-(vy-y)*s,y+(vx-x)*s+(vy-y)*c,vz) for vx,vy,vz in vertices]
    obj=polygon(name, vertices, [(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)], mat)
    edge = obj.modifiers.new('Rounded masonry', 'BEVEL')
    edge.width = .014
    edge.segments = 1
    return obj


def pillar(x, y, height=5.3, bottom=0, radius=.43):
    for w, h, z, mat in [(1.16,.23,.12,BASALT),(.96,.18,.32,STONE),(.78,.16,.49,TRIM)]:
        block(x,y,bottom+z,w,w,h,mat,.035)
    shaft = max(1, height-1.23)
    for i in range(6):
        h=shaft/6
        drum(x,y,bottom+.55+h*(i+.5),radius*(1-i*.025),radius*(1-i*.019),h-.019,
             TRIM if i == 5 else STONE,12)
    drum(x,y,bottom+height-.58,radius+.18,radius-.04,.27,TRIM,12)
    block(x,y,bottom+height-.34,1.05,1.05,.2,TRIM,.034)
    block(x,y,bottom+height-.14,.94,.94,.18,STONE,.03)


def lantern(x, y, z, cool=False):
    size=.22
    drum(x,y,z+.04,.29,.21,.12,BRONZE,12)
    drum(x,y,z+.21,size,size,.24,TEAL if cool else AMBER,8,.009)
    drum(x,y,z+.37,.08,.29,.17,BRONZE,8)
    for k in range(4):
        a=TAU*k/4+TAU/8
        block(x+size*math.cos(a),y+size*math.sin(a),z+.23,.035,.035,.31,BRONZE,.006)
    light=bpy.data.lights.new('Aether lamp', 'POINT')
    light.energy=48 if cool else 73
    light.color=(.20,.74,1.) if cool else (1,.53,.24)
    light.shadow_soft_size=.18
    lamp=bpy.data.objects.new('Aether lamp',light)
    bpy.context.collection.objects.link(lamp)
    lamp.location=(x,y-.1,z+.24)


def arch(y, middle, radius, width, stone_mat=TRIM, rotation=0):
    segments=18
    for i in range(segments):
        a=math.pi*i/segments
        b=math.pi*(i+1)/segments
        curved_wedge('Carved arch',0,y,middle,a+.010,b-.010,radius,radius+width,.65,stone_mat,rotation)
        curved_wedge('Bronze inlay',0,y-.35,middle,a+.012,b-.012,radius-.065,radius+.04,.09,BRONZE,rotation)


def floor(radius, depth=.5, height=0, tile_width=.78, tile_depth=.68):
    drum(0,0,height-depth*.52,radius,radius+.11,depth,BASALT,48)
    for i in range(48):
        a=TAU*(i+.5)/48
        block((radius-.12)*math.cos(a),(radius-.12)*math.sin(a),height-.13,
              .45,radius*TAU/48*.94,.21,TRIM,.025,a)
    for ix in range(-12,13):
        for iy in range(-10,11):
            x=(ix+(iy%2)*.5)*tile_width
            y=iy*tile_depth
            if math.hypot(x,y)>radius-.34: continue
            h=rng.uniform(.052,.094)
            block(x,y,height+h*.05,tile_width-.017,tile_depth-.019,h,
                  STONE if rng.random()>.12 else BASALT,.018,rng.uniform(-.015,.015))


def stairs(y, width, count, step=.27, landing=.43, z=0):
    for i in range(count):
        height=(i+1)*step
        block(0,y+i*landing,z+height*.5,width,.48,height,STONE,.033)
        block(0,y+i*landing-.14,z+height,width+.10,.17,.125,TRIM,.020)


def peaks():
    distant = LAND if opts.scene == 'arena' else material('Distant ridge', (.071,.097,.138), .98)
    for row,(height,start,end) in enumerate([(10.3,22.,71.),(5.6,14.,31.)]):
        vertices=[]
        count=52 if row==0 else 48
        rings=15 if row==0 else 12
        for r in range(rings):
            distance=start+(end-start)*r/(rings-1)
            for k in range(count+1):
                angle=TAU*k/count
                x=math.cos(angle)*distance
                y=math.sin(angle)*distance
                large=fractal(Vector((x*.102+row*55,y*.102,.13)),.95,2.05,3)
                rock=fractal(Vector((x*.37,y*.37,.13)),1.04,2.2,3)
                border=math.sin(math.pi*r/(rings-1))**.8
                z=-3.4+border*(max(.2,.85+large*1.2)*height+rock*1.42)
                vertices.append((x,y,z))
        faces=[]
        for r in range(rings-1):
            for k in range(count):
                a=r*(count+1)+k
                b=a+count+1
                faces.extend([(a,b+1,a+1),(a,b,b+1)])
        obj=polygon('Surrounding mountains',vertices,faces,distant if row==0 else LAND)
        for p in obj.data.polygons: p.use_smooth=True


def foothills():
    # Seat the masonry on exposed bedrock and join the platform to the mountain slopes.
    vertices = []
    sides, rings = 64, 24
    for ring in range(rings):
        r = .04 + ring*1.46
        for k in range(sides):
            a = TAU*k/sides
            x, y = r*math.cos(a), r*math.sin(a)
            drop = min(1, max(0, (r-5.9)/14.5))
            relief = fractal(Vector((x*.187,y*.187,.71)), .88,2.1,3)
            z = -.48 - 3.0*drop + relief*min(.94,max(0,(r-5.9)/3.2))
            vertices.append((x,y,z))
    faces = []
    for ring in range(rings-1):
        for k in range(sides):
            a, b = ring*sides+k, ring*sides+(k+1)%sides
            c, d = a+sides, b+sides
            faces.extend([(a,c,d),(a,d,b)])
    faces.append(tuple(range(sides)))
    obj = polygon('Bedrock terrace', vertices, faces, LAND)
    for face in obj.data.polygons:
        face.use_smooth = True


def rock(x, y, z, width, depth, height, mat=BASALT):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=(x,y,z))
    obj = bpy.context.object
    turn = rng.uniform(0, TAU)
    c, s = math.cos(turn), math.sin(turn)
    for vertex in obj.data.vertices:
        vx, vy, vz = vertex.co * rng.uniform(.75, 1.2)
        vertex.co = ((vx*c-vy*s)*width, (vx*s+vy*c)*depth, vz*height)
    obj.data.update()
    finish(obj, mat)


def gate():
    iron = material('Weathered gate iron', (.17,.18,.19), .61, .63, 'arena_iron')
    floor(6.65)
    stairs(-4.52,4.35,7,.18,.46)
    block(0,.52,.59,6.9,4.25,1.18,BASALT,.08)
    block(0,.52,1.22,7.02,4.18,.14,TRIM,.037)
    # The ribs support a deep passage, with a bronze mechanism set back inside.
    spring = 4.14
    for sign in [-1,1]:
        x = 2.57*sign
        for y in [.10, 1.60]:
            block(x,y,1.52,1.47,1.44,.45,TRIM,.065)
            for course in range(6):
                w = 1.29 if course % 2 == 0 else 1.21
                block(x,y,1.88+course*.37,w,1.35,.35,STONE,.038)
                block(x-sign*.59,y-.55,1.88+course*.37,.22,.27,.31,TRIM,.025)
            block(x,y,4.05,1.53,1.49,.22,TRIM,.058)
        # Lower walls carry the weight outward into the rock.
        for course, count in enumerate([4,4,4,3,3,2,2]):
            for j in range(count):
                x = sign*(3.16+j*.70+(course%2)*.12)
                y = 1.12+j*.38
                block(x,y,.98+course*.48,.72,1.43,.46,
                      TRIM if course == 6-j else STONE,.041,sign*.20)
        for j, (y, z, w) in enumerate([(1.13,1.12,1.48),(1.47,2.05,1.26),(1.80,2.74,1.03)]):
            block(sign*4.71,y,z,w,1.49,.72,BASALT,.077,sign*.18)
            if j < 2:
                block(sign*4.72,y-.03,z+.38,w+.08,1.55,.15,TRIM,.026,sign*.18)
        x = sign*3.31
        block(x,-.89,1.39,.76,.77,.22,TRIM,.044)
        block(x,-.89,1.67,.62,.60,.47,STONE,.045)
        lantern(x,-.89,1.92)

    for i in range(21):
        a = math.pi*i/21
        b = math.pi*(i+1)/21
        curved_wedge('Vault block',0,.80,spring,a+.006,b-.006,2.02,2.69,2.50,
                     TRIM if i%3 == 1 else STONE)
        curved_wedge('Outer voussoir',0,-.48,spring,a+.008,b-.008,2.64,2.91,.24,TRIM)
        curved_wedge('Inner moulding',0,-.50,spring,a+.010,b-.010,1.98,2.08,.20,TRIM)
        curved_wedge('Rear arch',0,2.11,spring,a+.009,b-.009,2.01,2.72,.23,TRIM)
    block(0,-.53,6.56,.35,.25,.47,BRONZE,.04)
    rhombus = [(0,-.68,6.78),(-.12,-.68,6.56),(0,-.68,6.34),(.12,-.68,6.56)]
    polygon('Keystone seal',rhombus,[(0,1,2,3)],iron)

    center = 3.18
    drum(0,1.27,center,1.90,1.90,.33,iron,48,.014).rotation_euler.x=math.pi/2
    for i in range(32):
        a = TAU*i/32
        b = TAU*(i+1)/32
        curved_wedge('Gate bezel',0,1.04,center,a+.011,b-.011,1.59,1.93,.24,BRONZE)
        curved_wedge('Recessed Aether',0,.93,center,a+.021,b-.021,1.54,1.585,.013,TEAL)
        if i%4 == 0:
            curved_wedge('Gate locking lug',0,.80,center,a+.028,b-.028,1.36,1.94,.20,iron)
            curved_wedge('Locking lug inlay',0,.69,center,a+.069,a+.13,1.44,1.81,.026,BRONZE)
    for i in range(8):
        a = TAU*i/8
        b = TAU*(i+1)/8
        curved_wedge('Blackened gate plate',0,1.08,center,a+.015,b-.015,.34,1.52,.10,iron)
        curved_wedge('Recessed door engraving',0,1.012,center,a+.04,b-.04,.99,1.015,.012,BRONZE)
    polygon('Aether key',[(0,.85,3.90),(-.21,.85,center),(0,.85,2.49),
                          (.21,.85,center),(0,.69,center),(0,.94,center)],
            [(4,1,0),(4,2,1),(4,3,2),(4,0,3),(5,0,1),(5,1,2),(5,2,3),(5,3,0)],TEAL)

    for sign in [-1,1]:
        for i in range(24):
            x = sign*rng.uniform(3.06,6.10)
            y = rng.uniform(-4.4,4.8)
            if math.hypot(x,y) < 6.45:
                scale = rng.uniform(.11,.46)
                rock(x,y,.035,scale*1.4,scale,.06+scale*.42,STONE if i%3 == 0 else BASALT)
        for x,y in [(sign*5.46,-2.9),(sign*4.87,3.82)]:
            drum(x,y,.19,.31,.44,.38,TRIM,10)
            lantern(x,y,.38,True)


def arena():
    iron = material('Blackened forged iron', (.16,.18,.19), .42, .78, 'arena_iron', normal_scale=.45)
    paver = material('Split-face slate', (.32,.36,.37), .79, texture='arena_slate', normal_scale=.92)
    floor(7.35)
    for ring,z,mat in [(4.95,.06,BASALT),(4.68,.14,TRIM),(4.51,.19,iron),(4.41,.24,paver),(1.37,.278,BASALT)]:
        drum(0,0,z,ring,ring,.09,mat,64,.014)

    # Stone joints and worn metal inlays remain legible from the low gameplay camera.
    sectors = 32
    for index in range(sectors):
        a = TAU * index / sectors
        b = TAU * (index + 1) / sectors
        for radius, z in [(4.21,.292),(1.44,.286)]:
            face = [(a+.012,radius),(a+.012,radius+.035),(b-.012,radius+.035),(b-.012,radius)]
            vertices = [(math.cos(theta)*r,math.sin(theta)*r,z+dz)
                        for dz in [-.008,.008] for theta,r in face]
            polygon('Duel circle inlay',vertices,
                    [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],BRONZE)
        turn = (a+b)/2
        for radius in [3.24,3.76]:
            block(radius*math.cos(turn),radius*math.sin(turn),.285,.28,.027,.013,
                  iron,.003,turn)
        if index % 4 == 0:
            points = [(1.33,0),(.85,.16),(.60,0),(.85,-.16)]
            vertices = [(x*math.cos(turn)-y*math.sin(turn),x*math.sin(turn)+y*math.cos(turn),.331)
                        for x,y in points]
            polygon('Duel seal compass',vertices,[(0,1,2,3)],BRONZE)
    drum(0,0,.306,.34,.34,.025,BRONZE,12,.007)
    drum(0,0,.322,.25,.25,.015,TEAL,12,.004)

    for side in [-1,1]:
        x=2.73*side
        for z,r,mat in [(.34,1.22,BASALT),(.43,1.16,paver),(.49,1.07,iron)]:
            drum(x,.3,z,r,r+.045,.12,mat,32,.011)
        for a in [-.5,.5,1.7]:
            lantern(x+.72*math.cos(a),.30+.72*math.sin(a),.49,side<0)
    # A low gallery and silhouette arch keep the skyline away from the card lanes.
    for i in range(12):
        a=i*TAU/12+.1
        if math.sin(a)<-.36: continue
        x,y=6.30*math.cos(a),6.30*math.sin(a)
        height=rng.uniform(2.55,3.45)
        pillar(x,y,height,radius=.36)
        block(x,y,height-.07,.67,.67,.08,iron,.014,a)
        lantern(x,y,height-.045, i%2==0)
    for i in range(12):
        a=i*TAU/12+.33
        if math.sin(a)<-.53:continue
        x,y=6.68*math.cos(a),6.68*math.sin(a)
        for z in [.55,.98,1.42]:
            block(x,y,z,2.45,.58,.39,STONE,.044,a+math.pi/2)
        block(x,y,1.68,2.41,.64,.14,TRIM,.019,a+math.pi/2)
    arch(6.13,2.82,1.61,.52)
    for pier in [-1.62,1.62]:
        pillar(pier,6.13,2.81,radius=.40)


def octagonal_section(name, center_y, bottom, top, lower_radius, upper_radius, mat, joint=0):
    angles = [TAU*(i+.5)/8 for i in range(8)]
    ring = [(math.cos(a),math.sin(a)) for a in angles]
    vertices = [(x*r,center_y+y*r,z) for z,r in [(bottom,lower_radius),(top,upper_radius)] for x,y in ring]
    faces = [tuple(reversed(range(8))),tuple(range(8,16))]
    faces.extend((i,(i+1)%8,8+(i+1)%8,8+i) for i in range(8))
    obj = polygon(name,vertices,faces,mat)
    if joint:
        bevel = obj.modifiers.new('Stone edge', 'BEVEL')
        bevel.width = joint
        bevel.segments = 1
    return obj


def wall_block(angle, center_y, distance, tangent, z, width, depth, height, mat, bevel=.025):
    c, s = math.cos(angle), math.sin(angle)
    block(c*distance-s*tangent,center_y+s*distance+c*tangent,z,width,depth,height,mat,bevel,angle+math.pi/2)


def tower():
    slate = material('Tower slate', (.21,.23,.24), .83, texture='arena_slate')
    copper = material('Weather-darkened copper', (.35,.22,.12), .55, .61, 'bronze', normal_scale=.43)
    window = material('Window mullions', (.17,.15,.11), .67, .44, 'arena_iron')
    honey = material('Tower window light', (.91,.41,.12), .48, emission=.94)
    center_y = 1.15
    floor(6.04, tile_width=.98, tile_depth=.84)
    octagonal_section('Fortress footing',center_y,.02,.37,3.94,3.72,BASALT,.048)
    octagonal_section('Foundation coping',center_y,.37,.52,3.79,3.80,TRIM,.023)
    octagonal_section('Recessed tower wall',center_y,.46,7.94,3.10,1.70,BASALT,.02)
    for base, top, lower, upper, course_count in [
            (.53,2.28,3.52,3.26,5),(2.42,4.32,3.16,2.82,5),
            (4.49,6.34,2.71,2.37,5),(6.53,7.97,2.30,2.13,4)]:
        step = (top-base)/course_count
        for n in range(8):
            angle = TAU*n/8
            glazed = n != 6 or base > 1.0
            width = .62 if base < 4 else .49
            back = upper*math.cos(math.pi/8)-.08
            if glazed:
                opening_height = top-base-step
                midpoint = top-opening_height*.5
                wall_block(angle,center_y,back,0,midpoint,width+.07,.08,opening_height,honey,.016)
                wall_block(angle,center_y,back+.06,0,midpoint,.058,.08,opening_height,window,.006)
                wall_block(angle,center_y,back+.07,0,midpoint,width+.07,.07,.052,window,.006)
            else:
                wall_block(angle,center_y,back,0,(base+top)*.5,1.42,.11,top-base,slate,.018)
            for row in range(course_count):
                z = base+step*(row+.5)
                r = lower+(upper-lower)*(row+.5)/course_count
                distance = r*math.cos(math.pi/8)
                span = 2*r*math.sin(math.pi/8)-.034
                opening = width if row >= 1 else 0
                if not glazed:
                    opening = {0:1.37,1:1.37,2:1.37,3:1.22,4:.94}[row]
                elif row == course_count-1:
                    opening *= .71
                if opening:
                    cheek = (span-opening)*.5
                    for side in [-1,1]:
                        offset = side*(opening+cheek)*.5
                        wall_block(angle,center_y,distance,offset,z,cheek-.022,.34,step-.024,
                                   TRIM if row == course_count-1 else STONE)
                        if glazed and row == course_count-1:
                            wall_block(angle,center_y,distance+.015,offset-side*(cheek*.5-.042),
                                       z,.106,.40,step-.021,TRIM,.018)
                else:
                    split = span*(.39 if row%2 else .58)
                    wall_block(angle,center_y,distance,(split-span)*.5,z,split-.018,.34,step-.023,STONE)
                    wall_block(angle,center_y,distance,split*.5,z,span-split-.018,.34,step-.023,STONE)
        octagonal_section('Projecting string course',center_y,top,top+.075,upper+.26,upper+.22,TRIM,.018)
        octagonal_section('Weathering course',center_y,top+.075,top+.17,upper+.23,upper+.13,slate,.025)

    # Ribbed buttresses and landings make the taper read as a load-bearing structure.
    for n in range(8):
        a = TAU*(n+.5)/8
        for z,r,w,h in [(.43,3.82,.87,.59),(1.10,3.62,.79,.76),(1.82,3.39,.75,.72),
                        (2.62,3.19,.65,.87),(3.45,2.99,.59,.78),(4.13,2.76,.56,.63),
                        (4.73,2.63,.49,.56),(5.31,2.48,.46,.61),(5.88,2.27,.42,.51)]:
            wall_block(a,center_y,r,0,z,w,.73,h,STONE,.053)
        wall_block(a,center_y,2.27,0,6.18,.55,.69,.19,TRIM,.042)
    stairs(-4.02,2.83,5,.12,.46)
    for sign in [-1,1]:
        block(sign*1.78,-2.05,.31,.64,2.04,.60,STONE,.055)
        block(sign*1.78,-2.05,.65,.72,2.12,.14,TRIM,.035)
        block(sign*1.19,-2.62,.49,.48,.52,.71,STONE,.044)
        lantern(sign*1.19,-2.62,.83)
    arch(-2.04,1.49,.68,.24)
    for z,r,w in [(8.14,2.36,.62),(8.35,2.28,.47),(8.58,2.02,.29)]:
        for n in range(8):
            a = TAU*n/8
            wall_block(a,center_y,r,0,z,w,.44,.32,TRIM,.035)
    octagonal_section('Tower crown eaves',center_y,8.26,8.47,2.44,2.35,slate,.04)
    octagonal_section('Copper roof',center_y,8.47,9.34,2.35,1.29,copper)
    octagonal_section('Copper spire',center_y,9.34,10.54,1.29,.12,copper)
    for n in range(8):
        a = TAU*(n+.5)/8
        vertices = [(r*math.cos(a)-t*math.sin(a),center_y+r*math.sin(a)+t*math.cos(a),z)
                    for r,z in [(2.37,8.49),(1.31,9.35),(.15,10.53)] for t in [-.035,.035]]
        polygon('Copper standing seam',vertices,[(0,1,3,2),(2,3,5,4),(2,3,1,0),(4,5,3,2)],BRONZE)
    drum(0,center_y,10.63,.094,.135,.28,BRONZE,10,.013)
    drum(0,center_y,10.82,.065,.086,.18,TEAL,10,.009)

    for n in range(36):
        a = TAU*n/36+rng.uniform(-.03,.03)
        r = rng.uniform(4.66,5.94)
        x,y = r*math.cos(a),r*math.sin(a)
        if y < -1 and abs(x) < 2.2:
            continue
        scale = rng.uniform(.16,.52)
        rock(x,y,.014,scale*1.36,scale,scale*.6,slate if n%3 == 0 else BASALT)


def merge_geometry():
    # One draw group per surface type, including its UVs, packed texture and vertex tint.
    for mat, items in material_objects.items():
        bpy.ops.object.select_all(action='DESELECT')
        for obj in items:
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            obj.select_set(True)
        bpy.context.view_layer.objects.active = items[0]
        bpy.ops.object.join()
        bpy.context.object.name = mat.name
        bpy.context.view_layer.objects.active = bpy.context.object
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

peaks()
if opts.scene != 'arena':
    foothills()
{'gate':gate,'arena':arena,'tower':tower}[opts.scene]()
merge_geometry()
bpy.ops.export_scene.gltf(filepath=str(opts.output/(opts.scene+'.glb')), export_format='GLB',
                         export_image_format='JPEG', export_image_quality=85, export_lights=True,
                         export_all_vertex_colors=False, export_vertex_color='ACTIVE')
if not opts.preview:
    raise SystemExit(0)

scene=bpy.context.scene
scene.world=bpy.data.worlds.new('Firstlight dusk')
scene.world.use_nodes=True
tree=scene.world.node_tree
env=tree.nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(str(ROOT/'firstlight_sky.png'))
tree.links.new(env.outputs['Color'],tree.nodes.get('Background').inputs[0])
tree.nodes.get('Background').inputs[1].default_value=1.0
sun=bpy.data.lights.new('Last sunlight','SUN')
sun.energy=2.8
sun.angle=.075
sun.color=(1.,.79,.60)
key=bpy.data.objects.new('Last sunlight',sun)
bpy.context.collection.objects.link(key)
key.rotation_euler=(Vector((.51,.39,-.78))).to_track_quat('-Z','Y').to_euler()
fill=bpy.data.lights.new('Moonlight','AREA')
fill.energy=720
fill.color=(.42,.61,1)
fill.shape='DISK'
fill.size=13.
lamp=bpy.data.objects.new('Moonlight',fill)
bpy.context.collection.objects.link(lamp)
lamp.location=(5,-4,11)
lamp.rotation_euler=(Vector((0,0,2))-lamp.location).to_track_quat('-Z','Y').to_euler()
cpos,target,lens={'gate':((4.5,-16.6,6.2),(0,.3,3.12),34),
                  'arena':((4.5,-14.1,8.1),(0,0,1.2),31),
                  'tower':((6.7,-18.9,6.8),(0,1.15,5.45),36)}[opts.scene]
camera=bpy.data.objects.new('Camera',bpy.data.cameras.new('Camera'))
bpy.context.collection.objects.link(camera)
camera.location=cpos
camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=lens
if opts.scene != 'arena':
    camera.data.sensor_fit = 'VERTICAL'
    camera.data.sensor_height = 24
scene.camera=camera
scene.render.engine='CYCLES'
scene.cycles.samples=36
scene.cycles.use_denoising = False
scene.view_settings.view_transform='AgX'
scene.use_nodes=True
nodes=scene.node_tree.nodes
nodes.clear()
layers=nodes.new('CompositorNodeRLayers')
glare=nodes.new('CompositorNodeGlare')
glare.glare_type='FOG_GLOW'
glare.threshold=1.3
scene.node_tree.links.new(layers.outputs['Image'],glare.inputs['Image'])
scene.node_tree.links.new(glare.outputs['Image'],nodes.new('CompositorNodeComposite').inputs['Image'])
scene.render.resolution_x, scene.render.resolution_y = {
    'gate': (1312, 432), 'arena': (936, 466), 'tower': (1472, 416),
}[opts.scene]
scene.render.threads_mode='FIXED'
scene.render.threads=3
scene.render.filepath=str(opts.output/(opts.scene+'.png'))
bpy.ops.render.render(write_still=True)
