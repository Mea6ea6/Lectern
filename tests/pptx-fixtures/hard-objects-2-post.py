import zipfile, re, copy
from lxml import etree
NS={'p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
RELNS='http://schemas.openxmlformats.org/package/2006/relationships'
zin=zipfile.ZipFile('base.pptx'); parts={n:zin.read(n) for n in zin.namelist()}
def X(n): return etree.fromstring(parts[n])
def S(n,t): parts[n]=etree.tostring(t,xml_declaration=True,encoding='UTF-8',standalone=True)
def slide(i): return f'ppt/slides/slide{i}.xml', f'ppt/slides/_rels/slide{i}.xml.rels'
def pic(sl,name): return sl.xpath(f'//p:pic[p:nvPicPr/p:cNvPr/@name="{name}"]',namespaces=NS)[0]
def rel_of(rels,rid): return rels.xpath(f'//*[@Id="{rid}"]')[0]
ct=X('[Content_Types].xml'); CT='http://schemas.openxmlformats.org/package/2006/content-types'
def default(ext,typ):
    if not ct.xpath(f'//*[local-name()="Default"][@Extension="{ext}"]'):
        e=etree.SubElement(ct,'{%s}Default'%CT); e.set('Extension',ext); e.set('ContentType',typ); ct.insert(0,e)
def swap(i,name,src,ext,typ):
    sn,rn=slide(i); sl=X(sn); rl=X(rn); p=pic(sl,name)
    rid=p.xpath('.//a:blip/@r:embed',namespaces=NS)[0]; r=rel_of(rl,rid)
    newname=f'ppt/media/image-{name.lower()}1.{ext}'; parts[newname]=open('img/'+src,'rb').read()
    r.set('Target','../media/'+newname.split('/')[-1]); default(ext,typ); S(rn,rl)
swap(3,'WEBP','a.webp','webp','image/webp'); swap(4,'EMF','s.emf','emf','image/x-emf'); swap(4,'WMF','s.wmf','wmf','image/x-wmf')
# SVG
sn,rn=slide(5); sl=X(sn); rl=X(rn); p=pic(sl,'SVG'); blip=p.xpath('.//a:blip',namespaces=NS)[0]
parts['ppt/media/vector1.svg']=open('img/s.svg','rb').read(); default('svg','image/svg+xml')
e=etree.SubElement(rl,'{%s}Relationship'%RELNS); e.set('Id','rId99'); e.set('Type',NS['r']+'/image'); e.set('Target','../media/vector1.svg'); S(rn,rl)
ext=etree.fromstring('<a:extLst xmlns:a="%s" xmlns:r="%s"><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId99"/></a:ext></a:extLst>'%(NS['a'],NS['r'])); blip.append(ext); S(sn,sl)
# linked + missing
sn,rn=slide(6); sl=X(sn); rl=X(rn)
p=pic(sl,'LINKED'); b=p.xpath('.//a:blip',namespaces=NS)[0]; rid=b.get('{%s}embed'%NS['r']); del b.attrib['{%s}embed'%NS['r']]; b.set('{%s}link'%NS['r'],rid)
r=rel_of(rl,rid); r.set('Target','file:///C:/Users/teacher/Pictures/photo.png'); r.set('TargetMode','External'); r.set('Type',NS['r']+'/image')
p=pic(sl,'MISSING'); rid=p.xpath('.//a:blip/@r:embed',namespaces=NS)[0]; rel_of(rl,rid).set('Target','../media/not-there.png')
S(sn,sl); S(rn,rl)
# tables
sn,rn=slide(7); sl=X(sn)
def gf(name): return sl.xpath(f'//p:graphicFrame[p:nvGraphicFramePr/p:cNvPr/@name="{name}"]',namespaces=NS)[0]
f=gf('NOSTYLE'); [x.getparent().remove(x) for x in f.xpath('.//a:tableStyleId',namespaces=NS)]
f=gf('BADSTYLE'); f.xpath('.//a:tableStyleId',namespaces=NS)[0].text='{AAAAAAAA-1111-2222-3333-444444444444}'
f=gf('INGROUP'); par=f.getparent(); idx=par.index(f)
grp=etree.fromstring('<p:grpSp xmlns:p="%s" xmlns:a="%s"><p:nvGrpSpPr><p:cNvPr id="90" name="Group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="457200" y="3840480"/><a:ext cx="5486400" cy="1828800"/><a:chOff x="457200" y="3840480"/><a:chExt cx="5486400" cy="1828800"/></a:xfrm></p:grpSpPr></p:grpSp>'%(NS['p'],NS['a']))
par.remove(f); grp.append(f); par.insert(idx,grp); S(sn,sl)
# OLE
sn,rn=slide(8); sl=X(sn); rl=X(rn); p=pic(sl,'OLE'); prev=p.xpath('.//a:blip/@r:embed',namespaces=NS)[0]
off=p.xpath('.//a:off',namespaces=NS)[0]; ex=p.xpath('.//a:ext',namespaces=NS)[0]
import openpyxl, io
wb=openpyxl.Workbook(); ws=wb.active
for r_ in range(1,6):
    for c_ in range(1,4): ws.cell(r_,c_,r_*c_)
bio=io.BytesIO(); wb.save(bio); parts['ppt/embeddings/Microsoft_Excel_Sheet1.xlsx']=bio.getvalue(); default('xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
e=etree.SubElement(rl,'{%s}Relationship'%RELNS); e.set('Id','rId98'); e.set('Type',NS['r']+'/package'); e.set('Target','../embeddings/Microsoft_Excel_Sheet1.xlsx'); S(rn,rl)
ole=etree.fromstring(f'''<p:graphicFrame xmlns:p="{NS['p']}" xmlns:a="{NS['a']}" xmlns:r="{NS['r']}"><p:nvGraphicFramePr><p:cNvPr id="91" name="OLE table"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="{off.get('x')}" y="{off.get('y')}"/><a:ext cx="{ex.get('cx')}" cy="{ex.get('cy')}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole"><p:oleObj name="Worksheet" r:id="rId98" imgW="4572000" imgH="3048000" progId="Excel.Sheet.12"><p:embed/><p:pic><p:nvPicPr><p:cNvPr id="0" name=""/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="{prev}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="{off.get('x')}" y="{off.get('y')}"/><a:ext cx="{ex.get('cx')}" cy="{ex.get('cy')}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:oleObj></a:graphicData></a:graphic></p:graphicFrame>''')
par=p.getparent(); par.replace(p,ole); S(sn,sl)
# picture fill + background
sn,rn=slide(9); sl=X(sn); rl=X(rn)
rid=rl.xpath('//*[@Type="%s/image"]'%NS['r'])[0].get('Id')
sp=sl.xpath('//p:sp[p:nvSpPr/p:cNvPr/@name="PICFILL"]',namespaces=NS)[0]; spPr=sp.find('p:spPr',NS)
for t in spPr.findall('a:solidFill',NS): spPr.remove(t)
bf=etree.fromstring(f'<a:blipFill xmlns:a="{NS["a"]}" xmlns:r="{NS["r"]}"><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill>'); spPr.insert(2,bf)
cs=sl.find('p:cSld',NS); bg=etree.fromstring(f'<p:bg xmlns:p="{NS["p"]}" xmlns:a="{NS["a"]}" xmlns:r="{NS["r"]}"><p:bgPr><a:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>'); cs.insert(0,bg); S(sn,sl)
S('[Content_Types].xml',ct)
with zipfile.ZipFile('stress.pptx','w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml',parts.pop('[Content_Types].xml'))
    for n,b in parts.items(): z.writestr(n,b)
print('ok')
