"""Makes the small set of handwriting the page learns from, out of EMNIST (NIST Special Database 19; Cohen et al. 2017).
python3 tools/data/digits.py <folder with the emnist-*.gz files>
Writes public/data/digits.webp: a sheet of 28 x 28 pictures, 100 across. First the ones to learn from, the digits in turn
(0, 1, 2 ... 9, 0, 1 ...), so that no list of answers is needed; then the ones it is tested on, never learned from; then 26
letters to fool it with (A to Z). src/data/sheet.ts says how many."""
import gzip
import os
import sys
import numpy as np
from PIL import Image

D = sys.argv[1]
LEARN, TEST, LETTERS = 9000, 1000, 8  # LETTERS: of each
def read(name):
    f = [os.path.join(r, x) for r, _, fs in os.walk(D) for x in fs if x == name + '.gz'][0]
    b = gzip.open(f).read()
    n = int.from_bytes(b[4:8], 'big')
    a = np.frombuffer(b, np.uint8, offset=16 if b[3] == 3 else 8)
    return a.reshape(n, 28, 28).transpose(0, 2, 1) if b[3] == 3 else a  # EMNIST lies on its side
rng = np.random.default_rng(7)
def pick(x, y, per, classes):
    out = []
    for c in classes:
        i = np.flatnonzero(y == c)
        out.append(x[rng.choice(i, per, replace=False)])
    return np.stack(out, 1).reshape(-1, 28, 28)  # one of each in turn
x, y = read('emnist-digits-train-images-idx3-ubyte'), read('emnist-digits-train-labels-idx1-ubyte')
tx, ty = read('emnist-digits-test-images-idx3-ubyte'), read('emnist-digits-test-labels-idx1-ubyte')
lx, ly = read('emnist-letters-test-images-idx3-ubyte'), read('emnist-letters-test-labels-idx1-ubyte')
learn, test, letters = pick(x, y, LEARN // 10, range(10)), pick(tx, ty, TEST // 10, range(10)), pick(lx, ly, LETTERS, range(1, 27))
al = np.concatenate([learn, test, letters]); n = len(al); rows = -(-n // 100)
sheet = np.zeros((rows * 28, 2800), np.uint8)
for i, a in enumerate(al): sheet[i // 100 * 28:i // 100 * 28 + 28, i % 100 * 28:i % 100 * 28 + 28] = a
os.makedirs('public/data', exist_ok=True); os.makedirs('src/data', exist_ok=True)
Image.fromarray(sheet).save('public/data/digits.webp', quality=int(sys.argv[2]) if len(sys.argv) > 2 else 45, method=6)
back = np.asarray(Image.open('public/data/digits.webp').convert('L')).astype(int)
print(sheet.shape, os.path.getsize('public/data/digits.webp') // 1024, 'kB; mean error', np.abs(back - sheet).mean().round(2), '; mean light of a picture', (al / 255).mean().round(3))
open('src/data/sheet.ts', 'w').write(f'/** What lies on public/data/digits.webp, 100 pictures a row (tools/data/digits.py). */\nexport const LEARN = {len(learn)};\nexport const TEST = {len(test)};\nexport const LETTERS = {len(letters)};\nexport const ACROSS = 100;\n')
