#!/usr/bin/env python3
"""Builds the PowerPoint samples that are hard on the viewer, into tests/fixtures/:
     hard-objects.pptx     9 slides: merged-cell table with PowerPoint's default style (not described in the file), PNG/JPG/GIF/BMP, WebP,
                           EMF + WMF pictures, SVG with PNG fallback, a picture linked from another computer and a picture that is gone,
                           tables, an embedded Excel object (only its picture is on the slide), picture fills and a picture background
     repair-ns0.pptx       every part written with ns0:/ns1: prefixes (what some programs do when they re-save a deck)
     repair-dangling.pptx  [Content_Types].xml lists slide masters that are not in the file
   needs: pip install python-pptx lxml openpyxl pillow.  The small EMF/WMF/SVG sources are in pptx-fixtures/img/.
   Run it only when a sample has to change; the result is committed, then run build-selftest-data.py."""
import os, re, shutil, subprocess, sys, tempfile, zipfile
import xml.etree.ElementTree as ET
here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'fixtures'); src = os.path.join(here, 'pptx-fixtures')
tmp = tempfile.mkdtemp()
os.makedirs(os.path.join(tmp, 'img'))
from PIL import Image, ImageDraw
im = Image.new('RGB', (160, 100), (40, 120, 200)); ImageDraw.Draw(im).rectangle((10, 10, 150, 90), outline='white', width=3)
for n, f in (('a.png', 'PNG'), ('a.jpg', 'JPEG'), ('a.gif', 'GIF'), ('a.webp', 'WEBP'), ('a.bmp', 'BMP'), ('a.tif', 'TIFF')): im.save(os.path.join(tmp, 'img', n), f)
for n in ('s.emf', 's.wmf', 's.svg'): shutil.copy(os.path.join(src, 'img', n), os.path.join(tmp, 'img', n))
for step in ('hard-objects-1-make.py', 'hard-objects-2-post.py'):
    shutil.copy(os.path.join(src, step), tmp)
    subprocess.run([sys.executable, '-I', step], cwd=tmp, check=True)
shutil.copy(os.path.join(tmp, 'stress.pptx'), os.path.join(out, 'hard-objects.pptx'))

# the two repairs start from a small plain deck (first 2 slides of base.pptx)
base = zipfile.ZipFile(os.path.join(tmp, 'base.pptx')); parts = {n: base.read(n) for n in base.namelist()}
def write(name, parts):
    with zipfile.ZipFile(os.path.join(out, name), 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', parts['[Content_Types].xml'])
        for n, b in parts.items():
            if n != '[Content_Types].xml': z.writestr(n, b)
p = dict(parts)
for n in p:                                          # ElementTree gives every namespace an ns0, ns1 … prefix when none are registered
    if n.endswith('.xml') or n.endswith('.rels'):
        try: p[n] = b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + ET.tostring(ET.fromstring(parts[n]))
        except ET.ParseError: pass
write('repair-ns0.pptx', p)
p = dict(parts); ct = p['[Content_Types].xml'].decode()
extra = ''.join('<Override PartName="/ppt/slideMasters/slideMaster%d.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' % i for i in (2, 3, 4))
p['[Content_Types].xml'] = ct.replace('</Types>', extra + '</Types>').encode()
write('repair-dangling.pptx', p)
shutil.rmtree(tmp)
print('ok:', [f for f in os.listdir(out) if f.startswith(('hard-', 'repair-'))])
