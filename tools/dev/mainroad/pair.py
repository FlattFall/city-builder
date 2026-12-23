# Mette due foto una sopra l'altra con le scritte PRIMA / DOPO. pair.py out.jpg prima.jpg dopo.jpg [larghezza] [titolo]
import sys, cv2, numpy as np
out, fa, fb = sys.argv[1:4]
W = int(sys.argv[4]) if len(sys.argv) > 4 else 1280
title = sys.argv[5] if len(sys.argv) > 5 else ''
def prep(f, label, col):
    im = cv2.imread(f); h, w = im.shape[:2]; s = W / w
    im = cv2.resize(im, (W, int(round(h * s))), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    k = W / 1280
    (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_DUPLEX, 1.1 * k, max(1, int(2 * k)))
    pad = int(12 * k)
    cv2.rectangle(im, (int(16 * k), int(16 * k)), (int(16 * k) + tw + 2 * pad, int(16 * k) + th + 2 * pad), col, -1)
    cv2.putText(im, label, (int(16 * k) + pad, int(16 * k) + pad + th), cv2.FONT_HERSHEY_DUPLEX, 1.1 * k, (255, 255, 255), max(1, int(2 * k)), cv2.LINE_AA)
    return im
a = prep(fa, 'PRIMA', (60, 60, 200)); b = prep(fb, 'DOPO', (70, 150, 50))
gap = np.full((int(10 * W / 1280), W, 3), 255, np.uint8)
parts = [a, gap, b]
if title:
    bar = np.full((int(56 * W / 1280), W, 3), 30, np.uint8)
    cv2.putText(bar, title, (int(16 * W / 1280), int(38 * W / 1280)), cv2.FONT_HERSHEY_DUPLEX, 0.9 * W / 1280, (255, 255, 255), max(1, int(1.6 * W / 1280)), cv2.LINE_AA)
    parts = [bar] + parts
cv2.imwrite(out, np.vstack(parts), [cv2.IMWRITE_JPEG_QUALITY, 90])
