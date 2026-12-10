from pathlib import Path
import numpy as np
from PIL import Image

target = Path(__file__).resolve().parents[1] / 'public/models/gentleman-golfer'
target.mkdir(parents=True, exist_ok=True)
n = 1024
y, x = np.mgrid[0:n, 0:n].astype(float)
rng = np.random.default_rng(27)

def save_normal(name, height):
    dy, dx = np.gradient(height)
    normal = np.stack((-dx, -dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    Image.fromarray(np.uint8(np.clip(normal * .5 + .5, 0, 1) * 255)).save(target / name)

# Woven threads under broad and fine intersecting brown plaid lines.
period = n / 6
dist_x = np.abs((x + 12) % period - period / 2)
dist_y = np.abs((y + 6) % period - period / 2)
dark = (dist_x < 10).astype(float) * .29 + (dist_y < 11).astype(float) * .26
thin = (np.abs(dist_x - 43) < 2) | (np.abs(dist_y - 39) < 2)
weave = 1.8 * np.sin(x * np.pi / 2) * np.sin(y * np.pi / 2)
noise = rng.normal(0, 1.0, (n, n))
base = np.stack([160 - dark * 127, 99 - dark * 82, 60 - dark * 51], axis=-1)
base += (weave + noise + thin * 6)[..., None]
Image.fromarray(np.uint8(np.clip(base, 0, 255))).save(target / 'tweed.png')
save_normal('tweed-normal.png', .12 * np.sin(x * np.pi / 2) * np.sin(y * np.pi / 2))

# Low-contrast vertical cable stitches: both the color and the normal map wrap.
column = (x % 64) - 32
phase = y / 32 * np.pi * 2
thread = np.exp(-((np.abs(column) - (7 + 5 * np.sin(phase / 2))) / 2.2) ** 2)
rib = np.exp(-((np.abs(column) - 29) / 2.1) ** 2)
height = thread * 1.3 + rib * .7 + .08 * np.cos(phase)
crease = np.exp(-((np.abs(column) - (11 + 5 * np.sin(phase / 2))) / 1.4) ** 2)
shade = thread * 9 + rib * 8 - crease * 12 - 4 + rng.normal(0, .55, (n, n))
cream = np.array([232, 208, 170])[None, None, :] + shade[..., None]
Image.fromarray(np.uint8(np.clip(cream, 0, 255))).save(target / 'knit.png')
save_normal('knit-normal.png', height)
print('Wrote four fabric textures to', target)
