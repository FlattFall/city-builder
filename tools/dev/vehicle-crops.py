# Ritagli di ogni veicolo da una serie di fotogrammi (f*.png + f*.json con le posizioni): python3 tools/dev/vehicle-crops.py cartella [colonne] [per foglio]
import sys, glob, json
from PIL import Image, ImageDraw
d = sys.argv[1]; W, H = 140, 110; sc = 2
crops = []
for f in sorted(glob.glob(d + '/f*.png')):
    im = Image.open(f); vs = json.load(open(f[:-4] + '.json'))
    for q in vs:
        x, y, k, L = q[:4]
        if 0 < x < im.width and 0 < y < im.height:
            c = im.crop((x - W // 2, y - H // 2 - 10, x + W // 2, y + H // 2 - 10)).resize((W * sc // 1, H * sc // 1), Image.NEAREST)
            ImageDraw.Draw(c).text((3, 3), f.split('/')[-1][2:12] + ' ' + k + ' L' + str(L) + ' ' + (str(q[4]) + ',' + str(q[5]) if len(q) > 4 else ''), fill='white')
            crops.append(c)
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 6
rows = (len(crops) + cols - 1) // cols
cw, ch = W * sc, H * sc
per = int(sys.argv[3]) if len(sys.argv) > 3 else 36
for p in range(0, len(crops), per):
    part = crops[p:p + per]; r = (len(part) + cols - 1) // cols
    S = Image.new('RGB', (cols * cw, r * ch), 'black')
    for i, c in enumerate(part): S.paste(c, ((i % cols) * cw, (i // cols) * ch))
    S.save(f'{d}/vc{p // per}.png')
print(len(crops))
