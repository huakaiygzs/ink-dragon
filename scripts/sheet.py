#!/usr/bin/env python3
"""Build labeled contact sheets and individual JPG stills from rendered PPMs."""
import glob
import os
import sys
from PIL import Image, ImageDraw, ImageFont

shots_dir = sys.argv[1] if len(sys.argv) > 1 else 'out/shots'
out_dir = sys.argv[2] if len(sys.argv) > 2 else 'out'
os.makedirs(os.path.join(out_dir, 'stills'), exist_ok=True)
files = sorted(glob.glob(os.path.join(shots_dir, '*.ppm')) + glob.glob(os.path.join(shots_dir, '*.jpg')))
if not files:
    print('no shots found'); sys.exit(1)

try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 24)
except Exception:
    font = ImageFont.load_default()

# individual stills (JPEG ~1600x900)
for i, fp in enumerate(files):
    im = Image.open(fp).convert('RGB')
    im2 = im.resize((1600, 900), Image.LANCZOS)
    base = os.path.splitext(os.path.basename(fp))[0]
    im2.save(os.path.join(out_dir, 'stills', base + '.jpg'), quality=90)

per_sheet = 6
cols = 2
cw, ch = 960, 540
rows = 3
sheets = (len(files) + per_sheet - 1) // per_sheet
for s in range(sheets):
    chunk = files[s * per_sheet:(s + 1) * per_sheet]
    sheet = Image.new('RGB', (cols * cw, rows * ch), (18, 16, 14))
    dr = ImageDraw.Draw(sheet)
    for k, fp in enumerate(chunk):
        im = Image.open(fp).convert('RGB').resize((cw, ch), Image.LANCZOS)
        x = (k % cols) * cw
        y = (k // cols) * ch
        sheet.paste(im, (x, y))
        base = os.path.splitext(os.path.basename(fp))[0]
        try:
            tval = float(base.split('_')[-1])
            label = 't = %.2f s' % tval
        except Exception:
            label = base
        tw = dr.textlength(label, font=font)
        dr.rectangle([x + 10, y + 10, x + 24 + tw, y + 46], fill=(15, 14, 12))
        dr.text((x + 17, y + 14), label, fill=(240, 230, 210), font=font)
    outp = os.path.join(out_dir, 'sheet_%d.jpg' % (s + 1))
    sheet.save(outp, quality=90)
    print('wrote', outp)
