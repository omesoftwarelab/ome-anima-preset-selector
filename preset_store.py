"""Catalogue storage. Legacy lists are migrated without recompressing previews."""
import hashlib
import json
import re
import shutil
import threading
import uuid
from datetime import datetime
from pathlib import Path

if __package__:
    from .color_tools import COLOR_KINDS, validate_targets
else:  # convert_previews.py imports this module directly
    from color_tools import COLOR_KINDS, validate_targets

ROOT = Path(__file__).resolve().parent
KINDS = ("style", "pose", "outfit", "expression", "camera", "framing", "composition", "effects", "background", "lighting", "accessory")
LOCK = threading.RLock()
VERSION = 2
SAFE_IMAGE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}\.webp")

def check_kind(kind):
    if kind not in KINDS:
        raise ValueError("Unknown preset type")

def standard_file(kind):
    check_kind(kind)
    return ROOT / "data" / kind / "presets.json"

def standard_images(kind):
    return standard_file(kind).parent / "previews"

def user_folder(kind):
    check_kind(kind)
    return ROOT / "user_data" if kind == "style" else ROOT / "user_data" / kind

def read_json(path, default):
    return json.loads(path.read_text(encoding="utf-8-sig")) if path.is_file() else default

def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    tmp.replace(path)

def read_rows(path):
    rows = read_json(path, [])
    if not isinstance(rows, list):
        raise ValueError(f"Expected JSON array: {path}")
    ids = set()
    for row in rows:
        if not isinstance(row, dict) or any(not isinstance(row.get(k), str) or not row[k].strip() for k in ("id", "style", "category", "prompt")):
            raise ValueError(f"Invalid preset in {path}")
        if row["id"] in ids or type(row.get("variant")) is not int or row["variant"] < 1:
            raise ValueError(f"Invalid ID or variant in {path}")
        ids.add(row["id"])
    return rows

def image_name(ident):
    # Existing normal IDs stay readable; arbitrary legacy IDs get a safe stable filename.
    if (re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,119}", ident) and not ident.isdecimal()
            and not re.fullmatch(r"(?i:con|prn|aux|nul|com[1-9]|lpt[1-9])", ident)):
        return ident + ".webp"
    return "id-" + hashlib.sha256(ident.encode()).hexdigest() + ".webp"

def categories_file(kind, custom=False):
    return (user_folder(kind) if custom else standard_file(kind).parent) / "categories.json"

def read_categories(kind, custom=False):
    path = categories_file(kind, custom)
    data = read_json(path, {"version": VERSION, "categories": []})
    if not isinstance(data, dict) or data.get("version") != VERSION or not isinstance(data.get("categories"), list):
        raise ValueError(f"Invalid category data: {path}")
    rows = data["categories"]
    ids = set()
    for c in rows:
        if not isinstance(c, dict) or not isinstance(c.get("id"), str) or not c["id"] or not isinstance(c.get("name"), str) or not c["name"].strip() or type(c.get("order")) is not int or c["id"] in ids:
            raise ValueError(f"Invalid category: {path}")
        ids.add(c["id"])
    return rows

def save_categories(kind, rows, custom=False):
    write_json(categories_file(kind, custom), {"version": VERSION, "categories": rows})

def category_id(kind, name, custom=False):
    return ("user-cat-" if custom else "cat-") + hashlib.sha256((kind+"\0"+name).encode()).hexdigest()[:24]

def category_for(kind, name, own, shared=(), custom=False, ident=None):
    if ident:
        for c in [*shared, *own]:
            if c["id"] == ident and c["name"] == name:
                return c
    for c in [*shared, *own]:
        if c["name"] == name:
            return c
    c = {"id": category_id(kind, name, custom), "name": name, "order": max([x["order"] for x in own]+[0])+10}
    # An administrator may rename an older category and then reuse its old name.
    if any(x["id"] == c["id"] for x in [*shared,*own]):
        c["id"] = ("user-cat-" if custom else "cat-") + uuid.uuid4().hex
    own.append(c)
    return c

def backup(paths):
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:8]
    dest = ROOT / ".migration_backups" / stamp
    for p in dict.fromkeys(paths):
        if p.is_file():
            target = dest / p.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, target)
    return dest

def migrate_standard(kind):
    target = standard_file(kind)
    legacy = ROOT / "data" / "anima-style-presets-150.json"
    legacy_active = kind == "style" and legacy.is_file()
    source = legacy if legacy_active else target
    source_images = ROOT / "previews" if legacy_active else standard_images(kind)
    if not source.is_file():
        return
    rows = read_rows(source)
    cats = read_categories(kind)
    old_cats = json.dumps(cats, ensure_ascii=False)
    changed = legacy_active
    copies = []
    cleanup = []
    inactive = []
    names = set()
    for i, r in enumerate(rows, 1):
        old = dict(r)
        cat = category_for(kind,r["category"],cats,ident=r.get("category_id"))
        name = image_name(r["id"])
        if name.casefold() in names:
            raise ValueError("Duplicate image filenames")
        names.add(name.casefold())
        prior = r.get("image")
        # A version 1 list is positional even if it included a numeric image field.
        old_image = source_images / (name if prior == name else f"{i:03}.webp")
        new_image = standard_images(kind) / name
        if old_image != new_image and old_image.is_file():
            copies.append((old_image,new_image)); cleanup.append(old_image)
        elif legacy_active and new_image.is_file() and not old_image.is_file():
            inactive.append(new_image)
        r.update(category_id=cat["id"], order=r.get("order", i*10) if type(r.get("order", i*10)) is int else i*10, image=name)
        changed |= old != r
    if not changed and not copies and old_cats == json.dumps(cats, ensure_ascii=False):
        return
    # Back up active AND inactive legacy/canonical files before touching either.
    files = [source,target,categories_file(kind)] + inactive + [p for pair in copies for p in pair]
    if legacy_active and source != target:
        files += list(standard_images(kind).glob("*.webp")) + list(source_images.glob("*.webp"))
    dest = backup(files)
    for a,b in copies:
        b.parent.mkdir(parents=True, exist_ok=True)
        tmp=b.with_suffix(".tmp"); shutil.copy2(a,tmp); tmp.replace(b)
    for p in inactive: p.unlink()
    save_categories(kind,cats)
    write_json(target,rows)
    if legacy_active:
        legacy.unlink()
    # Remove positional copies only after the new catalog is committed. Backup retains originals.
    for p in cleanup:
        if p.is_file() and p not in [b for _,b in copies]:
            p.unlink()
    print(f"[Anima Preset Selector] {kind}: migrated {len(rows)} presets; backup {dest}")

def migrate_user(kind):
    path = user_folder(kind) / "presets.json"
    if not path.is_file(): return
    rows = read_rows(path)
    cats = read_categories(kind,True)
    shared = []
    old_cats = json.dumps(cats,ensure_ascii=False)
    changed = False
    for i,r in enumerate(rows,1):
        if not isinstance(r.get("image"),str) or not re.fullmatch(r"[a-f0-9]{32}\.webp",r["image"]):
            raise ValueError("Invalid user image name")
        old=dict(r)
        # An existing user category keeps its own identity even if a standard category later uses the name.
        existing=next((c for c in cats if c["id"]==r.get("category_id")),None)
        c=existing or category_for(kind,r["category"],cats,shared,True)
        r.update(category_id=c["id"],order=r.get("order",i*10) if type(r.get("order",i*10)) is int else i*10)
        changed |= old != r
    if changed or old_cats!=json.dumps(cats,ensure_ascii=False):
        backup([path,categories_file(kind,True)])
        save_categories(kind,cats,True); write_json(path,rows)

def accessory_aliases():
    """Fixed, shipped mapping of historical standard IDs to canonical IDs."""
    data = read_json(standard_file("accessory").parent / "id_aliases.json", {})
    if (not isinstance(data, dict)
            or any(not isinstance(k, str) or not re.fullmatch(r"(?:outfit|accessory-variant)-[0-9]{3}", k)
                   or not isinstance(v, str) or not re.fullmatch(r"accessory-[0-9]{3}", v)
                   for k, v in data.items())
            or len(set(data.values())) != len(data)):
        raise ValueError("Invalid accessory ID aliases")
    return data

def canonical_favorite_keys(kind, keys):
    if kind != "accessory":
        return set(keys)
    aliases = accessory_aliases()
    return {("standard:" + aliases.get(k[9:], k[9:])) if isinstance(k, str) and k.startswith("standard:") else k
            for k in keys}

def migrate_accessory_ids():
    """Retire only known legacy preview names once their canonical replacements exist.
    Preserve a backup of the old files and favorites; leave user previews untouched.
    """
    aliases = accessory_aliases()
    if not aliases:
        return
    rows = {r["id"]: r for r in read_rows(standard_file("accessory"))}
    folder = standard_images("accessory")
    obsolete = []
    for old, new in aliases.items():
        if old in rows or new not in rows:
            continue
        if rows[new].get("image") != image_name(new) or not (folder / image_name(new)).is_file():
            continue
        p = folder / image_name(old)
        if p.is_file():
            obsolete.append(p)
    path = ROOT / "user_data" / "favorites.json"
    data = read_json(path, {})
    if not isinstance(data, dict) or not isinstance(data.get("accessory", []), list):
        raise ValueError("Invalid favorites")
    raw = data.get("accessory", [])
    keys = canonical_favorite_keys("accessory", raw)
    changed = set(raw) != keys
    if not obsolete and not changed:
        return
    backup(obsolete + ([path] if changed else []))
    if changed:
        data["accessory"] = sorted(keys)
        write_json(path, data)
    for p in obsolete:
        p.unlink()

def migrate(kind):
    with LOCK:
        check_kind(kind); migrate_standard(kind); migrate_user(kind)
        if kind == "accessory": migrate_accessory_ids()

def migrate_all():
    for kind in KINDS: migrate(kind)

def color_targets_file(kind, custom=False):
    if kind not in COLOR_KINDS:
        raise ValueError("このプリセット種類は色指定に対応していません")
    return (user_folder(kind) if custom else standard_file(kind).parent) / "color_targets.json"

def color_catalog(kind, custom=False):
    data = read_json(color_targets_file(kind,custom), {"version":1,"presets":{}})
    if (not isinstance(data,dict) or data.get("version")!=1
            or not isinstance(data.get("presets"),dict)):
        raise ValueError("色指定データが不正です")
    return data

def compatible_color_targets(raw, prompt):
    # A later manual preset edit must not break the entire gallery.
    result=[]
    if not isinstance(raw,list):
        return result
    for target in raw:
        try:
            result=validate_targets([*result,target],prompt)
        except ValueError:
            continue
    return result

def attach_color_targets(kind, rows, custom=False):
    if kind in COLOR_KINDS:
        catalog=color_catalog(kind,custom)["presets"]
        for row in rows:
            row["color_targets"]=compatible_color_targets(catalog.get(row["id"],[]),row["prompt"])
    return rows

def save_user_rows_and_colors(kind, rows, ident, targets):
    # Preserve the existing preset JSON schema. Update the custom sidecar only.
    if kind not in COLOR_KINDS:
        save_user_rows(kind,rows)
        return
    path=color_targets_file(kind,True)
    catalog=color_catalog(kind,True)
    old=catalog["presets"].get(ident,[])
    if old==targets:
        save_user_rows(kind,rows)
        return
    previous=path.read_bytes() if path.is_file() else None
    if targets:
        catalog["presets"][ident]=targets
    else:
        catalog["presets"].pop(ident,None)
    write_json(path,catalog)
    try:
        save_user_rows(kind,rows)
    except OSError:
        if previous is None:
            path.unlink(missing_ok=True)
        else:
            tmp=path.with_name(path.name+".tmp")
            tmp.write_bytes(previous);tmp.replace(path)
        raise

def standard_rows(kind):
    with LOCK:
        migrate(kind)
        cats={c["id"]:c for c in read_categories(kind)}
        rows=read_rows(standard_file(kind))
        result = [dict(p,custom=False,category=cats.get(p["category_id"],{}).get("name",p["category"]),category_order=cats.get(p["category_id"],{}).get("order",0)) for p in sorted(rows,key=lambda p:p["order"])]
        if kind == "accessory":
            aliases = accessory_aliases()
            for row in result:
                row["legacy_ids"] = [old for old, new in aliases.items() if new == row["id"]]
        return attach_color_targets(kind,result)

def user_rows(kind):
    with LOCK:
        migrate(kind)
        cats={c["id"]:c for c in read_categories(kind,True)}
        rows=[dict(p,custom=True,category=cats.get(p["category_id"],{}).get("name",p["category"]),category_order=cats.get(p["category_id"],{}).get("order",0)) for p in sorted(read_rows(user_folder(kind)/"presets.json"),key=lambda p:p["order"])]
        return attach_color_targets(kind,rows,True)

def save_user_rows(kind, rows):
    write_json(user_folder(kind)/"presets.json", [{k:v for k,v in r.items() if k not in ("category_order","color_targets")} for r in rows])

def all_rows(kind):
    return standard_rows(kind)+user_rows(kind)

def favorite_key(row):
    return ("user:" if row.get("custom") else "standard:")+row["id"]

def favorites(kind):
    check_kind(kind)
    data=read_json(ROOT/"user_data"/"favorites.json",{})
    if not isinstance(data,dict) or not isinstance(data.get(kind,[]),list): raise ValueError("Invalid favorites")
    return canonical_favorite_keys(kind, data.get(kind,[]))

def set_favorite(kind, ident, custom, enabled):
    if type(custom) is not bool or type(enabled) is not bool or not isinstance(ident,str): raise ValueError("Invalid favorite")
    with LOCK:
        path=ROOT/"user_data"/"favorites.json"
        data=read_json(path,{})
        if kind == "accessory" and not custom:
            ident = accessory_aliases().get(ident, ident)
        keys=favorites(kind); key=favorite_key({"id":ident,"custom":custom})
        if enabled:
            if not any(favorite_key(r)==key for r in all_rows(kind)): raise ValueError("Preset not found")
            keys.add(key)
        else: keys.discard(key)
        data[kind]=sorted(keys); write_json(path,data)
        return enabled

def preview_file(kind, source, name=None, ident=None):
    if source not in ("standard","user"): return None
    rows=standard_rows(kind) if source=="standard" else user_rows(kind)
    if source == "standard" and kind == "accessory":
        aliases = accessory_aliases()
        if isinstance(ident, str):
            ident = aliases.get(ident, ident)
        elif isinstance(name, str) and name.endswith(".webp") and name[:-5] in aliases:
            name = image_name(aliases[name[:-5]])
    if ident is not None:
        row=next((r for r in rows if r["id"]==ident),None)
        if row is None: return None
        name=row["image"]
    elif source=="standard" and isinstance(name,str) and re.fullmatch(r"[0-9]{3,}\.webp",name):
        i=int(name[:-5])-1
        if not 0<=i<len(rows): return None
        name=rows[i]["image"]
    if not isinstance(name,str) or not SAFE_IMAGE.fullmatch(name): return None
    if not any(r["image"]==name for r in rows): return None
    path=(standard_images(kind) if source=="standard" else user_folder(kind)/"previews")/name
    return path if path.is_file() else None
