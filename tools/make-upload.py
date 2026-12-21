#!/usr/bin/env python3
"""Writes a zip of the website for another host. Unpack it in the web folder (often public_html).
   python3 tools/make-upload.py [address] [output.zip]      default address: https://bbm.africa/"""
import pathlib, sys, zipfile

SITE = 'https://chedevs1111.github.io/bbcm-website/'
address = (sys.argv[1] if len(sys.argv) > 1 else 'https://bbm.africa/').rstrip('/') + '/'
out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'bbm-website-upload.zip')
root = pathlib.Path(__file__).resolve().parent.parent
folder = '/' + address.split('/', 3)[3]

# .mjs must be served as a script, or the booking page and the assistant do not start.
HTACCESS = f"""AddType text/javascript .mjs
AddType text/vcard .vcf
ErrorDocument 404 {folder}404.html
"""

with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(root.rglob('*')):
        name = p.relative_to(root).as_posix()
        if not p.is_file() or name.startswith(('.', 'tools/')) or name == 'README.md' or p.suffix == '.zip':
            continue
        data = p.read_bytes()
        if p.suffix in ('.html', '.vcf'):
            data = data.decode().replace(SITE, address).replace('<base href="/bbcm-website/">', f'<base href="{folder}">').encode()
        z.writestr(name, data)
    z.writestr('.htaccess', HTACCESS)
print(out, round(out.stat().st_size / 1e6, 1), 'MB')
