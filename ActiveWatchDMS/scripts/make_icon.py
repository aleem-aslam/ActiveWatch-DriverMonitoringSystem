# Builds the ActiveWatch launcher icon from the eagle logo.
# usage: python make_icon.py <logo.png> <android res dir> <out dir for previews>
import sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

LOGO, RES, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
BASE = (10, 13, 26)          # instrument navy, as in the app
BLUE = (74, 116, 255)        # app primary
BLUE_HI = (124, 155, 255)

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def eagle_mask():
    """White facets of the logo -> alpha mask, cropped to the eagle."""
    im = Image.open(LOGO).convert('RGB')
    lum = im.convert('L')
    # navy ~ 30, white ~ 250: soft threshold keeps anti-aliased edges
    m = lum.point(lambda v: 0 if v < 90 else 255 if v > 200 else int((v - 90) * 255 / 110))
    return m.crop(m.getbbox())


def radial(size, cx, cy, rx, ry, color, strength):
    """A soft elliptical glow layer (RGBA), computed directly (no resampling ring)."""
    import math
    W, H = size
    sm = 96  # compute small, then scale up smoothly
    a = Image.new('L', (sm, sm), 0)
    px = a.load()
    for j in range(sm):
        for i in range(sm):
            x, y = (i + 0.5) / sm * W, (j + 0.5) / sm * H
            d = math.hypot((x - cx) / rx, (y - cy) / ry)
            v = max(0.0, 1.0 - d)
            px[i, j] = int(255 * min(1.0, strength * v * v * (3 - 2 * v)))
    a = a.resize(size, Image.BILINEAR).filter(ImageFilter.GaussianBlur(max(1, W / 60)))
    layer = Image.new('RGBA', size, color + (0,))
    layer.putalpha(a)
    return layer


def background(px):
    s = (px, px)
    bg = Image.new('RGBA', s, BASE + (255,))
    bg.alpha_composite(radial(s, px * 0.5, px * 0.02, px * 0.75, px * 0.55, BLUE, 0.85))
    bg.alpha_composite(radial(s, px * 0.0, px * 1.0, px * 0.5, px * 0.4, BLUE, 0.35))
    bg.alpha_composite(radial(s, px * 1.0, px * 1.0, px * 0.5, px * 0.4, BLUE, 0.35))
    # faint dot grid, as on the app backdrop
    dots = Image.new('RGBA', s, (0, 0, 0, 0))
    d = ImageDraw.Draw(dots)
    step = px / 18
    r = max(0.6, px / 400)
    y = step / 2
    while y < px:
        x = step / 2
        while x < px:
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 22))
            x += step
        y += step
    bg.alpha_composite(dots)
    return bg


def eagle_layer(px, scale, glow=True, mono=False):
    """Eagle centred in a px*px transparent layer; scale = eagle height / px."""
    m = eagle_mask()
    h = int(px * scale)
    w = int(m.width * h / m.height)
    big = m.resize((w * 4, h * 4), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    big = big.point(lambda v: 0 if v < 70 else 255 if v > 185 else int((v - 70) * 255 / 115))
    em = big.resize((w, h), Image.LANCZOS)
    layer = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    ox, oy = (px - w) // 2, (px - h) // 2 + int(px * 0.01)
    if mono:
        white = Image.new('RGBA', (w, h), (255, 255, 255, 255))
        white.putalpha(em)
        layer.alpha_composite(white, (ox, oy))
        return layer
    if glow:
        halo = Image.new('L', (px, px), 0)
        halo.paste(em, (ox, oy))
        halo = halo.filter(ImageFilter.GaussianBlur(px * 0.045)).point(lambda v: int(v * 0.9))
        hl = Image.new('RGBA', (px, px), BLUE + (0,))
        hl.putalpha(halo)
        layer.alpha_composite(hl)
    # eagle: white at the top easing to a cool blue-white at the bottom, for depth
    grad = Image.new('RGBA', (w, h))
    gd = ImageDraw.Draw(grad)
    for yy in range(h):
        t = yy / max(1, h - 1)
        c = tuple(int(255 + (BLUE_HI[i] + (255 - BLUE_HI[i]) * 0.55 - 255) * t) for i in range(3))
        gd.line([(0, yy), (w, yy)], fill=c + (255,))
    grad.putalpha(em)
    layer.alpha_composite(grad, (ox, oy))
    return layer


def mask_shape(px, shape):
    big = px * 4
    m = Image.new('L', (big, big), 0)
    d = ImageDraw.Draw(m)
    if shape == 'circle':
        d.ellipse([0, 0, big - 1, big - 1], fill=255)
    else:
        d.rounded_rectangle([0, 0, big - 1, big - 1], radius=int(big * 0.23), fill=255)
    return m.resize((px, px), Image.LANCZOS)


def legacy(px, shape):
    """Pre-Android-8 icon: full composite clipped to a shape."""
    full = background(px)
    full.alpha_composite(eagle_layer(px, 0.62))
    out = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    out.paste(full, (0, 0), mask_shape(px, shape))
    return out


for name, k in DENS.items():
    d = os.path.join(RES, f'mipmap-{name}')
    a = int(round(108 * k))      # adaptive layers are 108dp
    l = int(round(48 * k))       # legacy icons are 48dp
    background(a).convert('RGB').save(os.path.join(d, 'ic_launcher_adaptive_back.png'))
    # eagle fills ~half the layer, inside the 66dp safe zone of every mask shape
    eagle_layer(a, 0.52).save(os.path.join(d, 'ic_launcher_adaptive_fore.png'))
    eagle_layer(a, 0.52, mono=True).save(os.path.join(d, 'ic_launcher_adaptive_mono.png'))
    legacy(l, 'square').save(os.path.join(d, 'ic_launcher.png'))
    legacy(l, 'circle').save(os.path.join(d, 'ic_launcher_round.png'))

# Play Store icon (512, square; the store applies its own rounding)
store = background(512)
store.alpha_composite(eagle_layer(512, 0.6))
store.convert('RGB').save(os.path.join(OUT, 'ic_launcher-playstore.png'))

# preview sheet: adaptive icon as launchers mask it, on dark and light wallpaper
def adaptive_preview(px, shape):
    full = background(px)
    full.alpha_composite(eagle_layer(px, 0.52))
    # launchers show the middle 72/108 of the layer
    c = int(px * 18 / 108)
    vis = full.crop((c, c, px - c, px - c)).resize((px, px), Image.LANCZOS)
    out = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    out.paste(vis, (0, 0), mask_shape(px, shape))
    return out

sheet = Image.new('RGBA', (1000, 560), (0, 0, 0, 255))
light = Image.new('RGBA', (1000, 280), (226, 230, 238, 255))
sheet.paste(light, (0, 280))
for row, y in enumerate([40, 320]):
    for i, shape in enumerate(['circle', 'square', 'circle']):
        icon = adaptive_preview(200, shape) if i < 2 else legacy(200, 'circle')
        sheet.alpha_composite(icon, (90 + i * 300, y))
sheet.convert('RGB').save(os.path.join(OUT, 'icon-preview.png'))
print('done')
