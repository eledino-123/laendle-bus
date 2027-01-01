"""Fußgänger als Einzelteile (Rumpf, Arm, Bein) für die Gehbewegung. Aufruf: build-personen.py <ziel.glb>"""
import os,sys
q=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'build-cockpit.py')).read();exec(q[:q.index('# ---------- Maße')])
for n in('jacke','haut','haar','hose','schuh'):FARB[n]=(.5,.5,.5)
def min_(*a):return np.minimum.reduce(a)
def jacke(p):
    q=p*V(1,1,1.25);d=su(elli(q,(0,1.26,-.01),(.195,.24,.165)),elli(q,(0,1.00,0),(.175,.26,.16)),.10);d=su(d,kapsel(p,(-.155,1.40,-.01),(.155,1.40,-.01),.062),.06);d=su(d,elli(q,(0,.86,0),(.185,.13,.165)),.08)
    d=np.maximum(d,.80-p[...,1]);d=d+.005*np.sin(p[...,1]*46+np.sin(p[...,0]*14)*2)*np.exp(-((p[...,1]-1.0)/.16)**2);return su(d,zyl(p,(0,1.43,-.01),(0,1.505,0),.072,.02),.03)
def haut(p):return su(su(elli(p,(0,1.645,.012),(.076,.108,.094)),elli(p,(0,1.585,.035),(.052,.055,.062)),.03),min_(kapsel(p,(0,1.46,-.01),(0,1.56,.0),.052),elli(p,(0,1.632,.108),(.013,.021,.016)),elli(p,(.078,1.635,0),(.012,.028,.018)),elli(p,(-.078,1.635,0),(.012,.028,.018))),.014)
def haar(p):d=elli(p,(0,1.668,-.006),(.087,.106,.104));g=np.maximum(p[...,2]-.045-(p[...,1]-1.67)*.55,1.60-p[...,1]+p[...,2]*.6);return np.maximum(d,g)+.0022*np.sin(p[...,0]*130+p[...,1]*40)
feld('rumpf',jacke,(-.27,.78,-.2),(.27,1.54,.2),.011,'jacke',1500);feld('rumpf2',haut,(-.12,1.42,-.1),(.12,1.78,.15),.0075,'haut',1100);feld('rumpf3',haar,(-.11,1.52,-.13),(.11,1.80,.13),.0085,'haar',600)
# Arm und Bein mit Drehpunkt im Ursprung
feld('arm_',lambda p:su(kapsel(p,(0,-.01,0),(.015,-.28,-.01),.058,.047),kapsel(p,(.015,-.28,-.01),(.005,-.51,.055),.046,.039),.03)+.003*np.sin(p[...,1]*60+p[...,0]*20),(-.08,-.57,-.08),(.09,.07,.12),.010,'jacke',700)
feld('arm_2',lambda p:su(elli(p,(.003,-.585,.072),(.027,.052,.036)),kapsel(p,(0,-.56,.085),(-.005,-.60,.105),.011),.01),(-.05,-.66,.02),(.05,-.52,.13),.0065,'haut',240)
feld('bein_',lambda p:su(kapsel(p,(0,.02,0),(0,-.42,.012),.092,.060),kapsel(p,(0,-.42,.012),(0,-.80,-.02),.061,.050),.04)+.0035*np.sin(p[...,1]*44+p[...,2]*12),(-.12,-.87,-.12),(.12,.13,.12),.012,'hose',800)
feld('bein_2',lambda p:np.maximum(su(elli(p,(0,-.845,.045),(.044,.05,.125)),elli(p,(0,-.82,-.025),(.042,.055,.055)),.03),-.885-p[...,1]),(-.06,-.9,-.11),(.06,-.75,.19),.0095,'schuh',340)
def zus(l,name):
    with bpy.context.temp_override(active_object=l[0],selected_editable_objects=l,selected_objects=l,object=l[0]):bpy.ops.object.join()
    l[0].name=name
for n in('rumpf','arm_','bein_'):zus([o for o in col.objects if o.name.startswith(n)],{'rumpf':'rumpf','arm_':'arm','bein_':'bein'}[n])
bpy.ops.export_scene.gltf(filepath=ZIEL,export_format='GLB',export_yup=True,export_texcoords=False,export_normals=True,export_animations=False)
