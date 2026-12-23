import sys, glob, json, cv2, numpy as np
src, out = sys.argv[1], sys.argv[2]
pat = sys.argv[3] if len(sys.argv) > 3 else 'top'
i0, i1 = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (0, 100)
cols = int(sys.argv[6]) if len(sys.argv) > 6 else 5
files = sorted(glob.glob(f'{src}/{pat}-*.*'))[i0:i1]
M = json.load(open(f'{src}/metrics.json'))
ims = []
for f in files:
    im = cv2.imread(f); k = int(f.split('-')[-1].split('.')[0]); m = M[k]
    cv2.rectangle(im, (0, 0), (im.shape[1], 16), (0, 0, 0), -1)
    cv2.putText(im, f"{k} s{m['seed']} {m['size']} {m['kind'][:3]} ch{m['raised']+m['lowered']} sa{m['sand']} r{m['ramps']} c{m['curves']}", (2, 12), cv2.FONT_HERSHEY_SIMPLEX, 0.36 if im.shape[1] < 400 else 0.5, (255, 255, 255), 1, cv2.LINE_AA)
    ims.append(im)
h, w = ims[0].shape[:2]
rows = (len(ims) + cols - 1) // cols
S = np.zeros((rows * h, cols * w, 3), np.uint8)
for n, im in enumerate(ims): S[(n // cols) * h:(n // cols) * h + h, (n % cols) * w:(n % cols) * w + w] = im
cv2.imwrite(out, S)
