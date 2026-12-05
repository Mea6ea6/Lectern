import copy, zipfile, shutil, re, io
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from lxml import etree
I='img/'
prs=Presentation(); prs.slide_width=Inches(13.333); prs.slide_height=Inches(7.5)
blank=prs.slide_layouts[6]
def title(s,t):
    tb=s.shapes.add_textbox(Inches(.5),Inches(.2),Inches(12),Inches(.7)); tb.text_frame.text=t; tb.text_frame.paragraphs[0].runs[0].font.size=Pt(28)
def table(s,x,y,w,h,rows,cols,merge=False):
    g=s.shapes.add_table(rows,cols,x,y,w,h); t=g.table
    for r in range(rows):
        for c in range(cols): t.cell(r,c).text=f'R{r}C{c}'
    if merge: t.cell(0,0).merge(t.cell(0,2)); t.cell(1,0).merge(t.cell(2,0))
    return g
# 1 table merged
s=prs.slides.add_slide(blank); title(s,'1 Table merged cells'); table(s,Inches(1),Inches(1.5),Inches(11),Inches(4),5,5,True)
# 2 png jpg gif
s=prs.slides.add_slide(blank); title(s,'2 PNG JPG GIF')
for i,f in enumerate(['a.png','a.jpg','a.gif']): s.shapes.add_picture(I+f,Inches(.5+i*4.2),Inches(1.5),Inches(4))
# 3 webp bmp tif
s=prs.slides.add_slide(blank); title(s,'3 BMP TIFF (webp injected later)')
s.shapes.add_picture(I+'a.bmp',Inches(.5),Inches(1.5),Inches(4)); s.shapes.add_picture(I+'a.tif',Inches(4.7),Inches(1.5),Inches(4))
s.shapes.add_picture(I+'a.png',Inches(8.9),Inches(1.5),Inches(4)).name='WEBP'
# 4 emf wmf
s=prs.slides.add_slide(blank); title(s,'4 EMF WMF')
s.shapes.add_picture(I+'a.png',Inches(.5),Inches(1.5),Inches(5)).name='EMF'
s.shapes.add_picture(I+'a.png',Inches(6.5),Inches(1.5),Inches(5)).name='WMF'
# 5 svg
s=prs.slides.add_slide(blank); title(s,'5 SVG with PNG fallback')
s.shapes.add_picture(I+'a.png',Inches(1),Inches(1.5),Inches(5)).name='SVG'
# 6 external link + missing
s=prs.slides.add_slide(blank); title(s,'6 linked picture and missing picture')
s.shapes.add_picture(I+'a.png',Inches(.5),Inches(1.5),Inches(5)).name='LINKED'
s.shapes.add_picture(I+'a.png',Inches(6.5),Inches(1.5),Inches(5)).name='MISSING'
# 7 tables: in group, no style, unknown style
s=prs.slides.add_slide(blank); title(s,'7 tables: group, no style id, unknown style id')
g1=table(s,Inches(.5),Inches(1.4),Inches(6),Inches(2),3,3); g1.name='NOSTYLE'
g2=table(s,Inches(6.8),Inches(1.4),Inches(6),Inches(2),3,3); g2.name='BADSTYLE'
g3=table(s,Inches(.5),Inches(4.2),Inches(6),Inches(2),3,3); g3.name='INGROUP'
# 8 OLE
s=prs.slides.add_slide(blank); title(s,'8 embedded Excel object (OLE) with preview picture')
s.shapes.add_picture(I+'a.png',Inches(1),Inches(1.5),Inches(5)).name='OLE'
# 9 picture fill + background picture
s=prs.slides.add_slide(blank); title(s,'9 picture fill and background picture')
sp=s.shapes.add_shape(1,Inches(1),Inches(1.5),Inches(5),Inches(3)); sp.name='PICFILL'
s.shapes.add_picture(I+'a.png',Inches(7),Inches(1.5),Inches(3)).name='BGPIC'
prs.save('base.pptx')
