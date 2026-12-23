#!/usr/bin/env python3
"""Writes a zip of the website for another host. Unpack it in the web folder (often public_html).
   python3 tools/make-upload.py [address] [output.zip]      default address: https://bbm.africa/"""
import datetime, pathlib, sys, zipfile

SITE = 'https://chedevs1111.github.io/bbcm-website/'
address = (sys.argv[1] if len(sys.argv) > 1 else 'https://bbm.africa/').rstrip('/') + '/'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'bbm-website-upload.zip')
root = pathlib.Path(__file__).resolve().parent.parent
folder = '/' + address.split('/', 3)[3]

# The host's starter index.php would otherwise open instead of our page.
# .mjs must be served as a script, or the booking page and the assistant do not start.
HTACCESS = f"""DirectoryIndex index.html
AddType text/javascript .mjs
AddType text/vcard .vcf
ErrorDocument 404 {folder}404.html
<IfModule mod_headers.c>
<FilesMatch "\\.(html|js|mjs|css)$">
Header set Cache-Control "no-cache"
</FilesMatch>
</IfModule>
"""

NOW = datetime.datetime.now().timetuple()[:6]

def add(z, name, data):
    # Without the 644 permission the host unpacks private files and answers 403.
    info = zipfile.ZipInfo(name, NOW)  # an old date would make browsers keep the previous pages
    info.external_attr = 0o100644 << 16
    z.writestr(info, data, zipfile.ZIP_DEFLATED)

with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(root.rglob('*')):
        name = p.relative_to(root).as_posix()
        if not p.is_file() or name.startswith(('.', 'tools/')) or name == 'README.md' or p.suffix == '.zip':
            continue
        data = p.read_bytes()
        if p.suffix in ('.html', '.vcf'):
            data = data.decode().replace(SITE, address).replace('<base href="/bbcm-website/">', f'<base href="{folder}">').encode()
        add(z, name, data)
    add(z, '.htaccess', HTACCESS)
print(out, round(out.stat().st_size / 1e6, 1), 'MB')
