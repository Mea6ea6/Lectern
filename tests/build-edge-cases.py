#!/usr/bin/env python3
"""Writes the awkward files for tests/edge.js into the folder given as the first argument (needs qpdf, python-pptx, openpyxl).
   Nothing here is committed: some of them are big."""
import os, shutil, subprocess, sys, zipfile
out = sys.argv[1]; fx = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
os.makedirs(out, exist_ok=True)
cp = lambda a, b: shutil.copy(os.path.join(fx, a), os.path.join(out, b))
cp('page.pdf', 'Курсовая работа (финал) №2.pdf')            # Cyrillic, spaces, brackets, a number sign
cp('charts-shapes.docx', 'Доклад по психологии — итог.docx')
cp('table.csv', 'таблица  с  двойными  пробелами.csv')
subprocess.run(['qpdf', '--encrypt', 'secret', 'secret', '256', '--', os.path.join(fx, 'page.pdf'), os.path.join(out, 'locked.pdf')], check=True)
for name, src in (('cut.zip', 'archive.zip'), ('cut.pptx', 'shapes-smartart.pptx'), ('cut.docx', 'charts-shapes.docx'), ('cut.xlsx', 'styles-charts.xlsx'), ('cut.pdf', 'page.pdf')):
    b = open(os.path.join(fx, src), 'rb').read(); open(os.path.join(out, name), 'wb').write(b[:int(len(b) * .6)])
open(os.path.join(out, 'Telegram_Web'), 'w').write('<!doctype html><title>x</title>')        # no extension
open(os.path.join(out, 'download.crdownload'), 'w').write('partial')                         # a type nobody knows
import openpyxl
wb = openpyxl.Workbook(write_only=True); ws = wb.create_sheet('Big')
for r in range(60000): ws.append([r, 'row %d' % r, r * 1.5, 'Иван Петров', r % 7, 'x' * 20, r / 3, 'end'])
wb.save(os.path.join(out, 'big.xlsx'))
from pptx import Presentation
from pptx.util import Inches
prs = Presentation(); s = prs.slides.add_slide(prs.slide_layouts[6])
s.shapes.add_movie(os.path.join(fx, 'v1.webm'), Inches(1), Inches(1), Inches(5), Inches(3), mime_type='video/webm')
prs.save(os.path.join(out, 'with-video.pptx'))
print('ok')
