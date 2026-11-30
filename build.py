"""בונה קובץ אחד (dist/yoman-shaot.html) שמכיל את כל האפליקציה – לשיתוף בקישור."""
import re, pathlib
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'style.css').read_text(encoding='utf-8')
hol = (root / 'holidays.js').read_text(encoding='utf-8')
app = (root / 'app.js').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '\n</style>')
html = html.replace('<script src="holidays.js"></script>', '<script>\n' + hol + '\n</script>')
html = html.replace('<script src="app.js"></script>', '<script>\n' + app + '\n</script>')
html = re.sub(r'<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?', '', html)
html = re.sub(r"<script>\s*if \('serviceWorker'.*?</script>\n?", '', html, flags=re.S)
html = html.replace('<!doctype html>', '<!DOCTYPE html>', 1)
out = root / 'dist' / 'yoman-shaot.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print(out, len(html))
