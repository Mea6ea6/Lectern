"""Rebuilds sw.js (the offline cache list). Run it after you change any file:  python3 make-sw.py
The version number changes automatically, so installed copies refresh themselves."""
import hashlib, os, json
root = os.path.dirname(os.path.abspath(__file__))
skip_dirs = {'Files', 'node_modules', 'docs', 'downloads', 'dist', 'tests', 'server'}      # tests/ is for the developer: it must not travel to every phone
files = ['./', 'Lectern.html', 'manifest.webmanifest']
h = hashlib.sha1()
for d, dirs, names in os.walk(root):
    dirs[:] = sorted(x for x in dirs if x not in skip_dirs and not x.startswith('.'))
    for n in sorted(names):
        rel = os.path.relpath(os.path.join(d, n), root).replace(os.sep, '/')
        if rel in ('sw.js', 'sw.template.js', 'make-sw.py', 'make-flash.py', 'README.md', 'vercel.json') or n.startswith('.') or n.endswith(('.txt', '.md')):
            continue
        if rel not in files:
            files.append(rel)
        h.update(rel.encode()); h.update(open(os.path.join(d, n), 'rb').read())
version = h.hexdigest()[:10]
template = open(os.path.join(root, 'sw.template.js')).read()
# Heavy libraries (over 150 KB) are not downloaded together with the app: on a phone those 6 MB compete with what the person is doing.
# They are fetched one by one in the background after the app has started (see 'fill' in sw.template.js) or the moment they are first needed.
later_also = {'app/modules/selftest-data.js'}                  # only the self-check page (Lectern.html#selftest) uses it
heavy = [f for f in files if (f.startswith('app/lib/') and os.path.getsize(os.path.join(root, f)) > 150 * 1024) or f in later_also]
core = [f for f in files if f not in heavy]
open(os.path.join(root, 'sw.js'), 'w').write(
    template.replace('__VERSION__', version).replace('__CORE__', json.dumps(core, indent=2)).replace('__LATER__', json.dumps(heavy, indent=2)))
print('sw.js written:', len(core), 'files at once +', len(heavy), 'later, version', version)
