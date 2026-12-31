# get.py OUTDIR: downloads the Poly Haven props (CC0, 1K glTF) that build.py turns into models/props
import json, os, sys, urllib.request
IDS = 'crowbar_01 medical_box wooden_crate_02 plastic_crate_02 barrel_03 utility_box_01 life_jacket hand_truck metal_stool_02 barrel_stove wooden_bucket_01 clipboard'.split()
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-list/1.0'}), timeout=60).read()
for i in IDS:
    f = json.loads(get('https://api.polyhaven.com/files/' + i))['gltf']['1k']['gltf']
    d = os.path.join(sys.argv[1], i)
    for name, x in [(i + '.gltf', f)] + list(f['include'].items()):
        q = os.path.normpath(os.path.join(d, name))
        assert q.startswith(os.path.normpath(d) + os.sep), name
        if not os.path.exists(q):
            os.makedirs(os.path.dirname(q), exist_ok=True)
            open(q, 'wb').write(get(x['url']))
    print(i)
