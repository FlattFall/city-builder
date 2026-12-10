# Prova "3 stili grafici" (10/12 notte): ridisegna la foto del gioco (tools/dev/artstyle-scene.js) in tre stili.
#   A = Pixel art 16 bit (pixel grandi, tavolozza di 32 colori, contorni scuri)
#   B = Fumetto (colori pieni e vivi, ombre a scalini, contorni neri spessi)
#   C = Acquerello (colori morbidi che sbordano, bordi più scuri del pigmento, carta, tratto a matita)
# Solo prova: il gioco non cambia. Uso: python3 tools/dev/artstyle-proposal.py scena.png cartella
import sys, os
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw, ImageFont
from scipy import ndimage

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
img = Image.open(SRC).convert('RGB')
CROP = tuple(int(v) for v in os.environ.get('CROP', '150,60,1400,760').split(','))
img = img.crop(CROP)
W, H = img.size

# ---------- A. Pixel art 16 bit ----------
ENDESGA = ['be4a2f', 'd77643', 'ead4aa', 'e4a672', 'b86f50', '733e39', '3e2731', 'a22633', 'e43b44', 'f77622', 'feae34', 'fee761',
           '63c74d', '3e8948', '265c42', '193c3e', '124e89', '0099db', '2ce8f5', 'ffffff', 'c0cbdc', '8b9bb4', '5a6988', '3a4466',
           '262b44', '181425', 'ff0044', '68386c', 'b55088', 'f6757a', 'e8b796', 'c28569']
def pixel_art(im, k=3):
    # prima si tolgono i dettagli più fini (puntini nell'erba), poi pixel grandi k x k e 40 colori in tutto
    small = im.filter(ImageFilter.MedianFilter(3)).resize((W // k, H // k), Image.BOX)
    small = ImageEnhance.Color(small).enhance(1.12)
    small = ImageEnhance.Contrast(small).enhance(1.06)
    q = small.quantize(colors=40, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    a = np.asarray(q).astype(np.int16)
    lum = a.mean(axis=2)
    # contorno di 1 pixel: dove c'è un salto forte di colore, il pixel più scuro dei due diventa ancora più scuro
    edge = np.zeros(lum.shape, bool)
    for dy, dx in ((1, 0), (0, 1), (-1, 0), (0, -1)):
        sh = np.roll(np.roll(a, dy, 0), dx, 1)
        diff = np.abs(a - sh).sum(axis=2)
        edge |= (diff > 120) & (lum < np.roll(np.roll(lum, dy, 0), dx, 1))
    out = a.copy()
    out[edge] = (out[edge] * 0.5).astype(np.int16)
    # luce in alto a sinistra: il pixel più chiaro sopra un contorno si schiarisce (riflesso)
    hi = np.roll(edge, -1, 0) & ~edge & (lum > 90)
    out[hi] = np.minimum(255, out[hi] + 18)
    q = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    return q.resize((W, H), Image.NEAREST)

# ---------- B. Fumetto ----------
def comic(im):
    sm = im.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.ModeFilter(5))   # via i puntini, zone di colore piene
    hsv = np.asarray(sm.convert('HSV')).astype(np.float32)
    h, sat, v = hsv[..., 0], hsv[..., 1], hsv[..., 2] / 255
    sat = np.clip(sat * 1.35 + 10, 0, 255)
    # luce a 4 scalini (cel shading) ma morbidi sul bordo di ogni scalino
    lv = np.array([0.32, 0.68, 0.86, 0.97])
    idx = np.clip(np.digitize(v, [0.45, 0.77, 0.91]), 0, 3)   # l'erba (v ~0.68-0.72) resta in uno scalino solo
    v2 = lv[idx] * 255
    rgb = np.asarray(Image.fromarray(np.stack([h, sat, v2], -1).astype(np.uint8), 'HSV').convert('RGB')).astype(np.float32)
    # contorni neri: bordi forti dell'immagine (oggetti), non la grana dell'erba
    L = np.asarray(sm.convert('L')).astype(np.float32)
    g = np.hypot(ndimage.sobel(L, 1), ndimage.sobel(L, 0))
    Hh = ndimage.sobel(h, 1) ** 2 + ndimage.sobel(h, 0) ** 2
    e = (g > 150) | ((Hh > 4000) & (sat > 60))
    e = ndimage.binary_opening(e, iterations=1) | (g > 260)
    e = ndimage.binary_dilation(e, iterations=1)
    ink = np.array([30, 24, 40], np.float32)
    rgb[e] = rgb[e] * 0.1 + ink * 0.9
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))

# ---------- C. Acquerello ----------
def watercolor(im):
    rnd = np.random.default_rng(7)
    soft = ImageEnhance.Color(im).enhance(1.18)
    soft = soft.filter(ImageFilter.ModeFilter(7)).filter(ImageFilter.GaussianBlur(1.4))   # macchie di colore che sbordano
    a = np.asarray(soft).astype(np.float32)
    # bordi del pigmento: dove il colore cambia, il colore si accumula e diventa più scuro
    lum = a.mean(axis=2)
    gx, gy = ndimage.sobel(lum, 1), ndimage.sobel(lum, 0)
    g = np.hypot(gx, gy); g = np.clip(g / 120, 0, 1)
    g = ndimage.gaussian_filter(g, 1.2)
    a *= (1 - 0.22 * g)[..., None]
    # colore più leggero: un po' verso il bianco della carta, toni caldi
    paper = np.array([248, 241, 226], np.float32)
    a = a * 0.86 + paper * 0.14
    a = 255 - (255 - a) * 0.92   # più luce, come la carta bianca sotto il colore
    a[..., 0] *= 1.03; a[..., 2] *= 0.96
    # granulazione e carta: rumore a due scale
    n1 = ndimage.gaussian_filter(rnd.standard_normal((H, W)), 1.0)
    n2 = ndimage.gaussian_filter(rnd.standard_normal((H, W)), 6.0)
    grain = 1 + 0.025 * n1 / n1.std() + 0.035 * n2 / n2.std()
    a *= grain[..., None]
    # tratto a matita sottile seppia sui contorni forti dell'immagine originale
    o = np.asarray(im).astype(np.float32).mean(axis=2)
    e = np.hypot(ndimage.sobel(o, 1), ndimage.sobel(o, 0)) > 210
    pencil = np.array([92, 66, 52], np.float32)
    a[e] = a[e] * 0.45 + pencil * 0.55
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

styles = [('A', 'Pixel art 16 bit', pixel_art(img)), ('B', 'Fumetto', comic(img)), ('C', 'Acquerello', watercolor(img))]
img.save(os.path.join(OUT, 'stile-0-adesso.png'))
for k, name, im in styles:
    im.save(os.path.join(OUT, f'stile-{k}-{name.lower().replace(" ", "-")}.png'))

# foglio di confronto 2x2
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26)
except Exception: font = ImageFont.load_default()
tw, th = W // 2, H // 2
sheet = Image.new('RGB', (tw * 2 + 30, (th + 46) * 2 + 20), (27, 33, 48))
d = ImageDraw.Draw(sheet)
for i, (k, name, im) in enumerate([('0', 'Adesso', img)] + styles):
    x, y = 10 + (i % 2) * (tw + 10), 10 + (i // 2) * (th + 46)
    d.text((x + 4, y + 4), (name if k == '0' else f'{k} · {name}'), fill=(255, 217, 102), font=font)
    sheet.paste(im.resize((tw, th), Image.LANCZOS if k != 'A' else Image.NEAREST), (x, y + 40))
sheet.save(os.path.join(OUT, 'confronto.png'))
print('ok', W, H)
