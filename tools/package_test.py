"""Build a deterministic developer-mode ZIP outside the checkout."""
from hashlib import sha256
from pathlib import Path
from sys import argv
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
target = Path(argv[1])
files = [root / name for name in ('manifest.json', 'background.js', 'index.html',
    'guide.html', 'options.html', 'popup.html', 'playground.html')]
for folder in ('icons', 'ui', 'shared', 'site', 'content'):
    files.extend(path for path in (root / folder).iterdir()
                 if path.suffix in {'.js', '.css', '.png'} and not path.name.startswith('.'))
with ZipFile(target, 'x') as bundle:
    for path in sorted(files):
        entry = ZipInfo(path.relative_to(root).as_posix())
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(target) as bundle:
    assert bundle.testzip() is None and 'manifest.json' in bundle.namelist()
    for path in files:
        assert bundle.read(path.relative_to(root).as_posix()) == path.read_bytes()
print(f'{len(files)} files, SHA-256 {sha256(target.read_bytes()).hexdigest()}')
