"""Convert numbered source images into stable ID previews. No source images are changed."""
import argparse
import re
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import preset_store as store
from PIL import Image, ImageOps

def main():
    p=argparse.ArgumentParser(); p.add_argument('source',type=Path); p.add_argument('--start',type=int,default=1); p.add_argument('--type',choices=store.KINDS,default='style'); a=p.parse_args()
    if not a.source.is_dir(): p.error('画像フォルダがありません')
    rows=store.standard_rows(a.type); dest=store.standard_images(a.type); dest.mkdir(parents=True,exist_ok=True)
    groups={}
    for f in a.source.iterdir():
        m=re.fullmatch(r'(\d{3,})-.+\.(png|webp)',f.name,re.I)
        if f.is_file() and m: groups.setdefault(int(m[1]),[]).append(f)
    count=0
    for i,row in enumerate(rows,a.start):
        files=groups.get(i,[]); name=row['image']
        if len(files)!=1: print(f'{i:05} -> {name}: '+('欠番' if not files else '重複')); continue
        out=dest/name
        try:
            with Image.open(files[0]) as im:
                im=ImageOps.exif_transpose(im).convert('RGB'); im.thumbnail((512,512),Image.Resampling.LANCZOS); tmp=out.with_suffix('.tmp'); im.save(tmp,'WEBP',quality=90);tmp.replace(out)
            count+=1; print(f'{files[0].name} -> {name}')
        except (OSError,ValueError) as exc: print(f'{files[0].name}: {exc}')
    for i in sorted(set(groups)-set(range(a.start,a.start+len(rows)))): print(f'{i:05}: 範囲外')
    print(f'完了: {count}/{len(rows)} 枚'); return int(count!=len(rows))
if __name__=='__main__': raise SystemExit(main())
