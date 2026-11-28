"""Exporta esqueleto + todas as animações do VoxEdit (pasta ME002) para me002.json.
Uso: python ME003/tools/exportar_me002.py ME002 me002.json"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voxlib as V
src, out = sys.argv[1], sys.argv[2]
bones = V.parse_vxr(os.path.join(src, 'me.vxr'))
anims = {os.path.basename(f)[3:-4]: V.parse_vxa(f, len(bones)) for f in sorted(glob.glob(os.path.join(src, 'me.*.vxa')))}
json.dump({'bones': bones, 'anims': anims}, open(out, 'w'), separators=(',', ':'))
print(len(anims), 'animações ->', out)
