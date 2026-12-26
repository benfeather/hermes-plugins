import json,struct,sys,collections,re
for p in sys.argv[1:]:
    f=open(p,'rb').read()
    n=struct.unpack('<I',f[12:16])[0]; g=json.loads(f[20:20+n]); N=g['nodes']
    par={c:i for i,x in enumerate(N) for c in x.get('children',[])}
    sb=g['extensions'].get('VRMC_springBone',{})
    d=collections.OrderedDict()
    for s in sb.get('springs',[]):
        js=s['joints']; k=(N[par[js[0]['node']]].get('name'),tuple((x,round(js[0].get(x,0),2)) for x in('stiffness','gravityPower','dragForce','hitRadius')),str(s.get('colliderGroups')))
        d.setdefault(k,[]).append(f"{N[js[0]['node']]['name']}x{len(js)}")
    print('##',p.split('/')[-1],'meshes',[m.get('name') for m in g['meshes']])
    for (a,b,c),v in d.items(): print(a,[x[1] for x in b],c,'::',' '.join(v))
    print('colliders',[(N[c['node']].get('name'),{k:{a:(b if isinstance(b,list) else round(b,3)) for a,b in v.items() if a!='offset' and a!='tail'} for k,v in c['shape'].items()}) for c in sb.get('colliders',[])])
