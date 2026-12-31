"""Fetch the two rotating exterior assemblies from the pinned FGAddon tree."""
import runpy,concurrent.futures as C
g=runpy.run_path('tools/fg-source.py')
assemblies=['R44/Models/Externals/'+name+'Rotor/' for name in ['Main','Tail']]
parts=[item for key in assemblies for item in g['directory'](key) if item.lower().endswith(('.ac','.png','.xml'))]
parts+=['Tecnam-P2006T/Models/Liveries/'+x for x in ('2048x2048/Full_White.png','Full_White.xml','Readme.txt')]
with C.ThreadPoolExecutor(4) as t:
 for name,path in zip(parts,t.map(g['get'],parts)):
  if not path:raise FileNotFoundError(name)
