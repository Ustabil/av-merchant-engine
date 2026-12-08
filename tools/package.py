"""Package only the allowlisted runtime files; exclude campaign documentation."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

Path('dist').mkdir(exist_ok=True)
with ZipFile('dist/av-merchant-engine.zip', 'w', ZIP_DEFLATED) as archive:
    for path in [Path('module.json'), *sorted(Path('scripts').rglob('*.js')), *sorted(Path('styles').glob('*.css'))]:
        archive.write(path, path.as_posix())
print('Created dist/av-merchant-engine.zip')
