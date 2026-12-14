"""Build Kohaku's costume and sculpt in Blender 4.3 using the studio animation rig.
Run after npm run model:robin, from tools/studio:
blender -b --factory-startup --python-exit-code 1 -P kohaku.py -- /path/to/Kohaku.blend
"""
import bpy
import sys
from math import pi, sin, cos, exp, atan2, sqrt
from pathlib import Path
from mathutils import Quaternion, Vector
from functools import lru_cache

folder = Path(__file__).resolve().parents[2] / 'assets/studio/models/parlor'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.view_settings.view_transform = 'Standard'
bpy.ops.import_scene.gltf(filepath=str(folder / 'robin.glb'))
objects = bpy.data.objects
objects['Songbird'].name = 'Kohaku'
# Retain joint pivots, fingers, facial topology and the original sitting corrective.
for obj in list(scene.objects):
    if obj.name.startswith(('Pinion', 'Orrery', 'Chime', 'Charm')):
        bpy.data.objects.remove(obj, do_unlink=True)
    elif obj.type == 'MESH' and (
        obj.name.startswith(('Head_Periwinkle','Cascade','Curl','Shoulder','Elbow','Ankle'))
        or obj.name.startswith('Spine_') and obj.name != 'Spine_Porcelain'
        or obj.name.startswith('Petticoat_') and obj.name != 'Petticoat_Velvet'
    ):
        bpy.data.objects.remove(obj, do_unlink=True)

@lru_cache(maxsize=None)
def rgb(n):
    return Vector(tuple(((n >> i & 255)/255)**2.2 for i in (16, 8, 0)))

def blend(a,b,t):
    return a.lerp(b, min(1., max(0., t)))

def ramp(colors, t):
    k = min(.99999,max(0,t))*(len(colors)-1)
    return blend(rgb(colors[int(k)]), rgb(colors[int(k)+1]), k-int(k))

def gaussian(x, w):
    return exp(-((x/w)**2))

def sample(rows,t):
    idx = min(.9999999, max(0, t)) * (len(rows)-1)
    i = int(idx)
    t = idx-i
    a, b, c, d = (rows[max(0,min(len(rows)-1,k))] for k in (i-1,i,i+1,i+2))
    return tuple(y+.5*t*(z-x+t*(2*x-5*y+4*z-w+t*(3*(y-z)+w-x))) for x,y,z,w in zip(a,b,c,d))

# Design measurements are in mm from the crown reference. Convert to Blender's Z-up frame.
def xyz(x,y,z):
    return (x*.001,-z*.001,-y*.001)

origins = {'Head':(0,421,6), 'Spine':(0,755,0), 'Hips':(0,813,0), 'Sing':(0,394,127)}
for side,tag in [(-1,'R'),(1,'L')]:
    origins.update({'Cascade'+tag:(side*115,287,-54), 'Curl'+tag:(side*90,353,70),
                    'Shoulder'+tag:(side*137,512,0), 'Elbow'+tag:(side*137,722,0),
                    'Ankle'+tag:(side*68,1552,0)})
class Surface:
    def __init__(self,name,parent,material):
        self.name,self.parent,self.material = name,parent,material
        self.points,self.faces,self.colors = [],[],[]
        self.offset = origins[parent]

    def grid(self,n,m,fn,reverse=False):
        ox, oy, oz = self.offset
        for j in range(m+1):
            for i in range(n+1):
                x,y,z,color = fn(i/n,j/m)
                a = len(self.points)
                self.points.append(xyz(x-ox,y-oy,z-oz))
                self.colors.extend((*color,1))
                if i<n and j<m:
                    corners = (a,a+n+1,a+n+2,a+1)
                    self.faces.append(corners[::-1] if reverse else corners)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points,[],self.faces)
        mesh.update()
        mesh.polygons.foreach_set("use_smooth",[True]*len(mesh.polygons))
        layer=mesh.color_attributes.new(name="Color",type="FLOAT_COLOR",domain="POINT")
        layer.data.foreach_set('color',self.colors)
        mesh.materials.append(bpy.data.materials[self.material])
        obj=bpy.data.objects.new(self.name,mesh)
        scene.collection.objects.link(obj)
        obj.parent=objects[self.parent]
        return obj

    def tube(self,rows,shade,n=16,m=None):
        # A rotation-minimizing frame keeps both flat ribbons and tapered locks continuous.
        m = m or 6*(len(rows)-1)
        data=[]
        normal=Vector((0,0,1))
        for j in range(m+1):
            t=j/m
            x,y,z,w,h = sample(rows,t)
            axis=(Vector(sample(rows,t+.0002)[:3])-Vector(sample(rows,t-.0002)[:3])).normalized()
            if abs(normal.dot(axis))>.999:
                normal=Vector((0,1,0))
            tangent=axis.cross(normal).normalized()
            normal=tangent.cross(axis).normalized()
            data.append((Vector((x,y,z)),tangent*max(.06,w),normal*max(.06,h)))
        def section(a,v):
            p,t,b=data[round(v*m)]
            s,c=sin(2*pi*a),cos(2*pi*a)
            q=p+t*s+b*c
            return (*q,shade(s,c,v,q))
        self.grid(n,m,section)

    def line(self,rows,color):
        self.tube([(*p[:3],p[3],p[3]) for p in rows],lambda *args:rgb(color),7,3*(len(rows)-1))

    def ring(self,rows,shade,x=0,fold=0,n=64,m=None):
        def profile(u,v):
            y,w,h,z=sample(rows,v)
            a=u*2*pi
            s,c = sin(a),cos(a)
            r=fold*sin(9*a+v*2)*(.25+v*.75)
            pos=(x+(w+r)*s,y+r/2,z+(h+r)*c)
            return (*pos,shade(s,c,v,pos))
        self.grid(n,m or 4*(len(rows)-1),profile)

    def bead(self,x,y,z,r,paint):
        self.grid(12,8,lambda u,v: (x+r*cos(2*pi*u)*sin(v*pi),y-r*cos(v*pi),z+r*sin(2*pi*u)*sin(v*pi),paint(cos(2*pi*u),sin(2*pi*u),v,None)),True)

def dye(obj, transform):
    mesh=obj.data
    layer=mesh.color_attributes.active_color
    for loop in mesh.loops:
        color=layer.data[loop.index]
        color.color=(*transform(Vector(color.color[:3]),mesh.vertices[loop.vertex_index].co),1)

def gold(s,c,v,p):
    return ramp([0x744023,0xe9a54d,0xffe699,0xfff2cf,0xbe712d],.45+.49*s-.08*c)

def ruby(s,c,v,p):
    return ramp([0x320f25,0x73122a,0xb42234,0xf26055,0xffb589],.38+.25*c-.14*s+.09*cos(v*6))

def espresso(s,c,v,p):
    return ramp([0x140e1a,0x261c25,0x493132,0x76544a],.45+.168*c-.12*s+.08*cos(9*atan2(s,c)+v*2))

def linen(s,c,v,p):
    return ramp([0x896c87,0xdfced1,0xfffaf1,0xfffdf6],.42+.25*c-.11*s+.09*cos(15*atan2(s,c)+v))

def skin(s,c,v,p):
    return ramp([0xb95b5b,0xf1a58d,0xffe6c8,0xfff1dc],.45+.3*c-.15*s)

# The iris keeps its highlights, while the limbal ring transitions from burgundy to coral.
def garnet(col,pos):
    r,g,b=col
    if min(col)>.34:
        return blend(col,rgb(0xffede0),.4)
    return Vector((min(1,1.62*g+.28*b+.055),.1*g+.007,.26*b+.011))
for tag in 'LR':
    dye(objects['Eye'+tag+'_Crystals'],garnet)
    dye(objects['Knee'+tag+'_Silk'],lambda col,p: blend(rgb(0x19131f),rgb(0x554044),col.x*.83))
    dye(objects['Knee'+tag+'_Velvet'],lambda col,p: blend(rgb(0x5b1525),rgb(0xdb543e),col.z))
    objects['Eye'+tag].scale.x=1.0
dye(objects['Head_Ink'],lambda col,p: blend(rgb(0x552419),rgb(0xeb965b),col.x))
# Lift the outer corners, including the socket and all matching eye layers.
for o in scene.objects:
    if o.type!='MESH' or o.parent is None or not o.parent.name.startswith(('Head','Eye','Lid')):continue
    x0,y0,z0=origins.get(o.parent.name,(o.parent.location.x*1000,421-o.parent.location.z*1000,0))
    for v in o.data.vertices:
        x,y=abs(v.co.x*1000+x0), y0-v.co.z*1000
        v.co.z+=.006*gaussian(x-81,22)*gaussian(y-328,40)
        v.co.x*=1+.022*gaussian(y-392,30)

# Shaped ear cartilage, concha, rose shadow and gold studs.
ears=Surface("Sylvan ears","Head","Porcelain")
studs=Surface("Rose studs","Head","Filigree")
for s in [-1,1]:
    ears.tube([(92*s,342,1,30,13),(122*s,337,8,26,15),(158*s,320,12,14,8),(195*s,299,14,.25,.15)],skin,24,32)
    ears.tube([(107*s,336,23,1,1),(125*s,334,23,16,2),(154*s,317,21,7,1),(185*s,304,17,.3,.3)],
              lambda a,c,v,p:blend(rgb(0xbc5a53),rgb(0xffc9a1),.38+.4*a*s),18)
    ears.line([(118*s,345,26,1),(128*s,334,25,3),(155*s,319,21,1.6),(181*s,305,18,.2)],0xffdbb8)
    studs.bead(124*s,353,19,5.6,gold)
    studs.bead(124*s,353,23,3.7,ruby)
ears.finish()
studs.finish()

def honey(s,c,v,p,bias=0):
    x,y,z=p
    strand=.045*sin(34*s+2*sin(pi*v))+.018*sin(s*82+v*2)
    value=.55+.19*c-.12*s+.06*cos(8*s)+bias+strand-.16*abs(s)**7
    color=ramp([0x804042,0xb96149,0xe39461,0xfac379,0xffdf9f,0xffefc3],value)
    shine=.63*gaussian(y-211-9*sin(x/21)-4*sin(s*9),14)+.38*gaussian(y-464+17*cos(x/16),28)
    color=blend(color,rgb(0xfffae0),shine*(.68+.28*cos(14*s))+.11*gaussian(s+.35,.085))
    warmth=max(0,min(1,(y-445)/308))
    color=blend(color,rgb(0xe68470),warmth*(.35+.23*cos(6*s)))
    color=blend(color,rgb(0xfff5ce),.18*gaussian(s-.39,.042))
    return blend(color,rgb(0x743533),.61*abs(s)**37)

def lock(node,s,profile,bias=0,thin=False):
    node.tube([(s*x,y,z,w,h) for x,y,z,w,h in profile],lambda a,c,t,q:honey(a,c,t,q,bias),10 if thin else 24, (4 if thin else 7)*(len(profile)-1))

crown=Surface("Honey · crown and fringe","Head","Periwinkle")
crown.ring([(122,1,2,-13),(133,56,70,-15),(160,97,109,-12),(205,124,146,-10),
            (252,134,152,-13),(304,133,130,-36),(359,121,93,-48),(402,90,69,-64),(427,1,1,-68)],
            lambda s,c,v,p:honey(s,c,v,p,-.06),fold=1.3,n=128)
for s,tag in [(-1,'R'),(1,'L')]:
    for i in range(8):
        a=i*.211
        x,z=cos(a),sin(a)
        lock(crown,s,[(8,126,-15,6,6),(47*x,134,-16-z*57,18,10),
              (102*x,159,-18-z*102,26,18),(124*x,213,-16-z*137,29,22),
              (136*x,266,-14-z*150,29,18),(119*x,340,-42-z*116,23,15),
              (92*x,409,-64-z*68,16,11),(66*x,437+12*cos(i*4),-68-z*37,.1,.2)],-.06)
    for i in range(3):
        lock(crown,s,[(2,132,-6,5,5),(45,136,29-i*15,16,10),(89,160,69-i*29,22,12),
                   (118,211,79-i*31,25,15),(131,263,52-i*23,24,14),(121,311,34-i*19,11,10),
                   (122,357,17-i*17,.2,.2)],.03*i)
    # Distinct tapered bangs. Keep an open window over each iris.
    for k in range(3):
        lock(crown,s,[(4+s*7,127,9,6,7),(24+k*8,142,75-k*9,18,13),
                  (42+k*21,195,131-k*14,24,19),(48+k*24,244,149-k*20,25,12),
                  (63+k*20,283+k*15,140-k*18,17,11),
                  (86+k*14,310+k*30,110-k*13,.25,.2)],.02*k)
    fringe=Surface("Sidelock."+tag,"Curl"+tag,"Periwinkle")
    lock(fringe,s,[(89,230,81,11,9),(105,277,94,21,13),(110,340,79,22,12),
                   (102,403,92,16,9),(78,449,102,10,6),(55,478,110,.4,.25)])
    lock(fringe,s,[(113,248,75,6,8),(129,310,51,12,7),(124,386,47,13,9),
                   (101,444,62,8,6),(108,472,60,.15,.15)],-.05)
    lock(fringe,s,[(111,289,89,2,3),(114,361,88,4,2),(95,426,109,3,2),
                   (68,453,118,.1,.1)],.04,True)
    fringe.finish()

for x,lean,y0 in [(-19,-18,305),(-5,16,329),(16,42,307)]:
    lock(crown,1,[(4,124,12,3,4),(x*.7,130,72,15,8),(x,174,136,22,18),
                   (x-6,233,151,23,16),(x+3,279,160,15,11),(lean,y0,147,.1,.2)],.03)
lock(crown,1,[(-3,154,118,4,3),(-8,214,166,6,3),(0,283,171,4.3,3),(29,323,144,.2,.1)],.12,True)
crown.finish()
band=Surface("Vermilion band and rabbit bow","Head","Velvet")
pins=Surface("Bow seam","Head","Filigree")
band.tube([(155*sin(a),278-166*cos(a),32+12*cos(a),7,19) for a in [i*.14 for i in range(-11,12)]],ruby,22)
for s,tag in [(-1,'R'),(1,'L')]:
    # Tangent across the brow, asymmetric padded silk bow.
    end=46-7*s
    band.tube([(0,120,51,5,4),(34*s,111,53,14,12),(65*s,87,48,22,12),(92*s,67,39,14,7),(110*s,end,30,.15,.2)],ruby,32)
    band.tube([(13*s,116,65,.1,.2),(37*s,105,68,7,2),(65*s,83,63,9,2),(96*s,60,48,.18,.4)],
              lambda a,c,v,p:blend(rgb(0x651124),rgb(0xae2734),a*.5+.28))
    pins.line([(22*s,102,64,.2),(59*s,71,62,1.6),(87*s,60,47,1.2),(109*s,end,32,.1)],0xff9782)
    band.tube([(117*s,222,-74,23,19),(146*s,225,-73,37,35),(161*s,228,-74,27,29)],ruby,24)
    tail=Surface("Amber twin-tail."+tag, "Cascade"+tag,"Periwinkle")
    # Resting pivot is tilted backwards by the rig. Fan ribbons around a bent centreline.
    for k in range(9):
        a=k*pi*2/9
        f=cos(a)
        b=sin(a)
        endX=219+54*f+31*cos(k*2)
        endY=750+71*sin(2.1*k)+21*s
        lock(tail,s,[(138,222,-78,9,12),(170+13*f,194+14*b,-83+13*b,24,16),
             (194+18*f,224+4*f,-84+24*b,28,21),(200+30*f,308,-85+37*b,27,22),
             (211+30*f,407,-60+41*b,25,22),(247+39*f,510+21*f,-22+b*45,23,19),
             (285+49*f,566+23*f,-10+46*b,21,19),(282+55*f,635+25*f,6+55*b,19,13),
             (endX+16,endY-48,24+54*b,11,8),(endX,endY-19,28+51*b,6,4),
             (endX+14+13*b,endY,18+61*b,.18,.15)],.086*b)
    for k in range(5):
        x=227+9*k
        lock(tail,s,[(164,215,-57,4,3),(201+6*k,242,-48,4,3),(x-11,401,-22-17*k,3,2),
                 (x+70,542+12*k,4-14*k,3,2),(x+87,607+11*k,24-6*k,2.5,2),
                 (x+64,670+12*k,27,1.7,1.3),(x+31,674+11*k,29,.15,.14)],.08,True)
        lock(tail,s,[(157,201,-61,6,5),(173+k*8,266,-25,11,8),(174+k*12,392,-4+6*k,9,6),
                  (203+k*15,486,35+3*k,8,5),(250+k*18,555+11*k,73-4*k,6,4),
                  (273+k*12,620+18*k,78-3*k,3,3),(250+k*12,660+17*k,77,.1,.1)],.04,True)
    tail.finish()
band.bead(0,116,56,16,ruby)
band.finish()
pins.finish()

# Sculpt a high-collared blouse, split jacket, piping and a knot & tassel brooch.
shirt=Surface('Ivory blouse','Spine','Silk')
coat=Surface('Cropped brocade jacket','Spine','Velvet')
red=Surface('Vermilion lapels','Spine','Silk')
chain=Surface('Plum knot and tassels','Spine','Filigree')
shirt.ring([(440,39,40,2),(460,48,48,1),(490,121,69,5),(519,139,81,6),
            (558,125,95,14),(597,123,102,12),(644,109,90,7),(701,99,76,7),
            (748,104,74,5),(773,91,68,3)],linen,fold=3.7,n=96)
shirt.ring([(438,40,45,4),(461,48,49,4),(485,80,59,4)],linen)
for s in [-1,1]:
    def panel(u,v):
        a0=.31+.31*sin(v*pi*.95)+.08*v
        a=a0+(pi-a0)*u
        y,w,d,z=sample([(466,82,64,2),(488,152,79,1),(528,161,97,5),(574,147,119,10),
                 (611,136,112,10),(685,114,95,7),(742,126,96,3),(774,132,94,4)],v)
        y+=27*(1-v)*cos(a)-18*v*cos(a*1.3)
        pos=(w*sin(a)*s,y,z+d*cos(a))
        color=espresso(sin(a)*s,cos(a),v,pos)
        if u<.04 or v>.927:
            color=blend(color,rgb(0x861e2c),.84)
        if .037<u<.044 or .92<v<.93 or v>.972:
            color=gold(sin(a),cos(a),v,pos)
        return (*pos,color)
    coat.grid(101,56,panel,s==-1)
    def lapel(u,v):
        x,y,z=sample([(49,468,46),(115,478,60),(125,501,80),(100,557,104),
                      (83,605,111),(70,661,94),(69,719,86),(75,781,82)],v)
        w=16+12*sin(pi*v)
        color=espresso(.4,.9,v,None)
        if u<.23: color=ruby(.2,.45,v,None)
        if .19<u<.26 or u<.06: color=gold(u-.5,.7,v,None)
        return (s*(x+(u-.5)*w),y,z+4*sin(pi*u)-10*(u-.5),color)
    coat.grid(22,54,lapel,s<0)
    shirt.tube([(6*s,462,50,7,3),(32*s,481,68,21,4),(48*s,515,91,.3,.3)],linen,20)
    red.tube([(4*s,497,90,3,4),(24*s,510,103,17,6),(48*s,528,118,22,9),(58*s,539,120,20,8),(62*s,542,121,.3,1)],ruby,24)
    red.line([(5*s,500,100,.2),(24*s,509,112,1.9),(49*s,527,129,1.5),(62*s,540,128,.2)],0x68132b)
    red.tube([(7*s,507,91,6,6),(16*s,553,117,10,5),(28*s,593,126,11,5),(37*s,616,119,10,3)],ruby,16)
    shirt.line([(s*1,530,100,.2),(s*4,589,118,1.4),(s*6,662,99,1),(s*7,720,86,.2)],0xbf9e9d)
red.bead(0,503,98,15,ruby)
for i in range(28):
    u=i/27
    chain.bead(168*u-84,579+23*sin(pi*u),115+10*sin(pi*u),3.4,gold)
chain.bead(-84,579,116,10,gold)
for i in range(5):
    a=i*2*pi/5
    chain.tube([(84+sin(a+0.55*sin(t*pi))*20*sin(pi*t),578-cos(a+0.55*sin(t*pi))*20*sin(t*pi),120+4*sin(t*pi),2.9,2.9)
        for t in (0,.21,.47,.72,1)],gold,9)
    chain.bead(84+14*sin(a),578-14*cos(a),122,7,gold)
    chain.bead(84+14*sin(a),578-14*cos(a),127,4.9,ruby)
chain.bead(84,578,130,7,gold)
for s in [-1,1]:
    chain.line([(84,589,120,2.6),(85+6*s,615,113,2.1),(88+11*s,648+6*s,103,2.1)],0xd39954)
    chain.bead(88+11*s,648+6*s,104,6,gold)
    chain.tube([(88+11*s,650+6*s,103,4,5),(88+12*s,668+6*s,104,8,7),(88+16*s,696+6*s,99,7,6)],gold)
for part in (coat,shirt,red,chain): part.finish()

for s,tag in [(-1,'R'),(1,'L')]:
    x=s*137
    upper=Surface('Jacket sleeve.'+tag,'Shoulder'+tag,'Velvet')
    upper.ring([(466,2,4,0),(476,28,29,0),(504,44,46,0),(560,47,47,0),
                (614,42,43,0),(678,42,42,0),(715,44,45,0),(736,36,34,0),(751,1,1,0)],espresso,x,3)
    def banding(a,c,v,q):
        if v<.06 or v>.94:return gold(a,c,v,q)
        pattern = abs((atan2(a,c)/pi*10)%2-1)
        col=ruby(a,.39,v,q)
        return blend(col,rgb(0xfcac6a),.53*gaussian(pattern-v,.043))
    upper.ring([(584,49,49,0),(602,48,48,0),(621,47,47,0)],banding,x,1.3,140,24)
    upper.finish()
    lower=Surface('Bell cuff.'+tag,'Elbow'+tag,'Velvet')
    lower.ring([(686,1,2,0),(700,38,38,0),(737,49,49,0),(781,46,45,0),
                (859,49,47,0),(900,54,51,0),(922,55,53,0)],espresso,x,3.5,56)
    lower.ring([(889,55,55,0),(892,55,55,0),(896,55,55,0)],gold,x,2)
    lower.ring([(906,59,57,0),(925,59,57,0),(928,54,54,0),(925,40,40,0),(925,14,14,0)],ruby,x,2)
    lower.ring([(925,24,19,0),(934,20,18,0),(938,19,16,0)],linen,x)
    lower.finish()
    shoe=Surface('Mary Jane.'+tag,'Ankle'+tag,'Velvet')
    x=s*68
    shoe.ring([(1520,26,28,0),(1548,30,32,1),(1582,37,65,26),(1603,36,68,27)],espresso,x)
    shoe.ring([(1554,32,36,-2),(1577,37,72,30),(1592,45,89,43),(1618,44,89,43)],ruby,x)
    shoe.ring([(1614,46,91,43),(1619,46,91,43),(1629,44,89,43),(1630,1,1,43)],espresso,x)
    shoe.ring([(1563,35,50,13),(1569,37,57,21),(1575,38,61,23)],ruby,x)
    shoe.bead(x+35*s,1567,38,7,gold)
    shoe.finish()

# Re-cut the pleated panel while preserving the seated shape key for every clip.
skirt=objects['Petticoat_Velvet']
mesh=skirt.data
for j in range(22):
    v=j/21
    for i in range(145):
        idx=j*145+i
        a=2*pi*i/144
        f=sin(16*a+.29*v)
        w=109+v*132+f*11*v
        d=85+v*104+f*10*v
        x,y,z=w*sin(a),736+v*317+f*5*v,d*cos(a)
        droop=0.058-(813-y)/1000
        rise=min(1,max(0,(z+50)/123))*min(1,max(0,droop/.07))
        p=xyz(x,y-813,z)
        mesh.vertices[idx].co=p
        keys=mesh.shape_keys.key_blocks
        keys[0].data[idx].co=p
        h=.093+.17*(z/1000-.05)-max(0,droop)*.19-.114*min(1,max(0,(abs(x)-127)/100))
        keys[1].data[idx].co=(p[0], p[1]-.83*rise*droop, p[2]+rise*(h-p[2]))
def pleat(col,p):
    x,y,z=p
    a=atan2(x,-y)
    if -.214<z<-.201 or abs(abs(a)-.735)<.033 or abs(abs(a)-1.02)<.025:
        return gold(sin(a),cos(a),0,p)
    return ramp([0x140f18,0x231d26,0x41333a,0x795243],.44+.21*sin(16*a-.4)+.11*cos(a)+.08*col.z)
dye(skirt,pleat)
belt=Surface("Obsidian belt","Hips","Velvet")
belt.ring([(717,108,86,0),(729,110,89,0),(754,115,93,0),(767,123,96,0)],espresso)
belt.finish()

# A side-seat glance keeps both eyes visible from across the short edge.
for action in bpy.data.actions:
    if not action.name.endswith('_Head') or action.name.split('_')[0] in ('Idle','Jump','Wave'):
        continue
    curves=sorted([fc for fc in action.fcurves if fc.data_path=='rotation_quaternion'], key=lambda fc:fc.array_index)
    if len(curves)!=4:
        continue
    for keys in zip(*(fc.keyframe_points for fc in curves)):
        q = Quaternion([k.co.y for k in keys])
        offset = .49 if action.name.startswith(('Win','Celebrate')) else .325
        turned=(Quaternion((0,0,1),offset) @ q @ Quaternion((1,0,0),.103)).normalized()
        for k,v in zip(keys,turned):
            k.co.y=v
            k.interpolation='LINEAR'

# Store the animation strips alongside the editable objects. The exporter merges by track name.
scene.frame_start=0
scene.frame_end=192
scene.frame_set(0)
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.shading.light='FLAT'
            view.shading.color_type='VERTEX'
            view.overlay.show_overlays=False
            view.region_3d.view_distance=2.18
            view.region_3d.view_location=(0,0,.84)
            view.region_3d.view_rotation=(.7071068,.7071068,0,0)
            view.region_3d.view_perspective='ORTHO'
bpy.ops.object.select_all(action='DESELECT')
bpy.data.orphans_purge(do_recursive=True)
if '--' in sys.argv:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index('--')+1]).resolve()),compress=True)
bpy.ops.export_scene.gltf(filepath=str(folder / 'kohaku-blender.glb'), export_format="GLB",
    export_animation_mode='ACTIONS',export_vertex_color='ACTIVE',export_force_sampling=False,
    export_optimize_animation_size=False,export_extras=False)
