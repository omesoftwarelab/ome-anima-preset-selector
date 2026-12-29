import base64
import io
import json
import re
import threading
import uuid
from aiohttp import web
from PIL import Image, ImageOps
from server import PromptServer
from . import preset_store as store
from .prompt_builder import build_prompt
from .color_tools import COLOR_KINDS, validate_targets, apply_colors
from .integrated_builder import ACCESSORY_STATE_TYPE, decode_accessories, AnimaIntegratedPromptBuilder

LOCK = store.LOCK

class BaseSelector:
    KIND = "style"
    @classmethod
    def INPUT_TYPES(cls):
        try:
            rows = store.standard_rows(cls.KIND)
            first = rows[0] if rows else {}
        except (ValueError, OSError) as exc:
            print(f"[Anima Preset Selector] {cls.KIND}: {exc}")
            first = {}
        return {"required": {
            "preset_id": ("STRING", {"default": first.get("id", "")}),
            "style_name": ("STRING", {"default": first.get("style", "")}),
            "tags": ("STRING", {"default": first.get("prompt", ""), "multiline": True}),
        }}
    RETURN_TYPES = ("STRING", "STRING", "STRING")
    RETURN_NAMES = ("tags", "style_name", "preset_id")
    FUNCTION = "select"
    CATEGORY = "OME Anima"
    def select(self, preset_id, style_name, tags):
        return tags, style_name, preset_id

class AnimaStyleSelector(BaseSelector):
    pass

class AnimaPoseSelector(BaseSelector):
    KIND = "pose"
    RETURN_NAMES = ("tags", "pose_name", "preset_id")

class AnimaOutfitSelector(BaseSelector):
    KIND = "outfit"
    RETURN_NAMES = ("tags", "outfit_name", "preset_id")

class AnimaExpressionSelector(BaseSelector):
    KIND = "expression"
    RETURN_NAMES = ("tags", "expression_name", "preset_id")

class AnimaCameraSelector(BaseSelector):
    KIND = "camera"
    RETURN_NAMES = ("tags", "camera_name", "preset_id")

class AnimaFramingSelector(BaseSelector):
    KIND = "framing"
    RETURN_NAMES = ("tags", "framing_name", "preset_id")

class AnimaCompositionSelector(BaseSelector):
    KIND = "composition"
    RETURN_NAMES = ("tags", "composition_name", "preset_id")

class AnimaEffectsSelector(BaseSelector):
    KIND = "effects"
    RETURN_NAMES = ("tags", "effects_name", "preset_id")

class AnimaBackgroundSelector(BaseSelector):
    KIND = "background"
    RETURN_NAMES = ("tags", "background_name", "preset_id")

class AnimaLightingSelector(BaseSelector):
    KIND = "lighting"
    RETURN_NAMES = ("tags", "lighting_name", "preset_id")

class AnimaAccessorySelector:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"state": (ACCESSORY_STATE_TYPE, {"default": "[]"})}}

    RETURN_TYPES = ("STRING", "STRING", "STRING")
    RETURN_NAMES = ("tags", "accessory_names", "preset_ids")
    FUNCTION = "select"
    CATEGORY = "OME Anima"

    @classmethod
    def VALIDATE_INPUTS(cls, state):
        try:
            decode_accessories(state)
        except ValueError as exc:
            return str(exc)
        return True

    def select(self, state):
        rows = decode_accessories(state)
        return (build_prompt(accessory=[apply_colors(r) for r in rows]),
                ", ".join(r.get("style", "") for r in rows),
                json.dumps([r["id"] for r in rows], ensure_ascii=False))

routes = PromptServer.instance.routes

def kind_of(request):
    kind = request.match_info.get("preset_type", "style")
    if kind not in store.KINDS:
        raise web.HTTPNotFound()
    return kind

def error(exc):
    return web.json_response({"error": str(exc)}, status=400)

@routes.post("/anima_preset_selector/prompt-preview")
async def prompt_preview(request):
    """Exactly the same string as the integrated node output, without queuing a job."""
    try:
        data = await request.json()
        if not isinstance(data, dict):
            raise ValueError("プリセット設定はJSONオブジェクトで指定してください")
        prompt, = AnimaIntegratedPromptBuilder().compose(data["state"])
        return web.json_response({"prompt": prompt}, headers={"Cache-Control": "no-store"})
    except (ValueError, KeyError, TypeError) as exc:
        return error(exc)

@routes.get("/anima_style_selector/presets")
@routes.get("/anima_preset_selector/{preset_type}/presets")
async def listing(request):
    kind = kind_of(request)
    try:
        with LOCK:
            fav = store.favorites(kind)
            return web.json_response([dict(r, favorite=store.favorite_key(r) in fav) for r in store.all_rows(kind)])
    except (ValueError, OSError) as exc:
        return error(exc)

@routes.get("/anima_style_selector/image/{kind}/{name}")
@routes.get("/anima_preset_selector/{preset_type}/image/{kind}/{name}")
async def preview(request):
    kind = kind_of(request)
    source, name = request.match_info["kind"], request.match_info["name"]
    path = store.preview_file(kind, source, name=name)
    if path is None: raise web.HTTPNotFound()
    return web.FileResponse(path, headers={"Cache-Control": "no-cache"})

@routes.get("/anima_preset_selector/{preset_type}/preview/{kind}/{ident}")
async def preview_by_id(request):
    path = store.preview_file(kind_of(request), request.match_info["kind"], ident=request.match_info["ident"])
    if path is None: raise web.HTTPNotFound()
    return web.FileResponse(path, headers={"Cache-Control": "no-cache"})

@routes.post("/anima_preset_selector/{preset_type}/favorite")
async def favorite(request):
    try:
        d = await request.json()
        enabled = store.set_favorite(kind_of(request), d["id"], d["custom"], d["favorite"])
        return web.json_response({"favorite": enabled})
    except (ValueError, KeyError, TypeError, OSError) as exc:
        return error(exc)

def image_bytes(raw):
    if not isinstance(raw, str) or len(raw) > 900_000:
        raise ValueError("画像が大きすぎます")
    with Image.open(io.BytesIO(base64.b64decode(raw, validate=True))) as img:
        if img.width * img.height > 40_000_000:
            raise ValueError("画像が大きすぎます")
        img = ImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((512, 512), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, "WEBP", quality=90)
        return buf.getvalue()

@routes.post("/anima_style_selector/save")
@routes.post("/anima_preset_selector/{preset_type}/save")
async def register(request):
    kind = kind_of(request)
    try:
        d = await request.json()
        ident = d.get("id")
        style, category, prompt = (d[k].strip() for k in ("style", "category", "prompt"))
        variant = d["variant"]
        if not style or not category or not prompt or type(variant) is not int or variant < 1 or len(prompt) > 20000 or len(style) > 200 or len(category) > 200:
            raise ValueError("入力項目を確認してください")
        raw = d.get("image")
        image = image_bytes(raw) if raw else None
        with LOCK:
            rows = store.user_rows(kind)
            old = next((p for p in rows if p["id"] == ident), None)
            if ident and not old:
                raise ValueError("自作プリセットのみ編集できます")
            if any(p["style"] == style and p["variant"] == variant and p["id"] != ident for p in rows):
                raise ValueError("名前とパターン番号が重複しています")
            if not old and image is None:
                raise ValueError("画像を指定してください")
            targets=[]
            if kind in COLOR_KINDS:
                if "color_targets" in d:
                    targets=validate_targets(d["color_targets"],prompt)
                elif old:
                    targets=store.compatible_color_targets(old.get("color_targets",[]),prompt)
            ident = ident or uuid.uuid4().hex
            cats = store.read_categories(kind, True)
            shared = []
            c = store.category_for(kind, category, cats, shared, True, d.get("category_id") or (old or {}).get("category_id"))
            name = old["image"] if old else ident + ".webp"
            row = dict(id=ident, style=style, category=category, prompt=prompt,
                       variant=variant, image=name, custom=True, category_id=c["id"],
                       order=old["order"] if old else max([p["order"] for p in rows]+[0])+10)
            path = store.user_folder(kind) / "previews" / name
            previous = path.read_bytes() if path.exists() and image is not None else None
            if image is not None:
                path.parent.mkdir(parents=True, exist_ok=True)
                tmp = path.with_suffix(".tmp")
                tmp.write_bytes(image)
                tmp.replace(path)
            if old:
                rows[rows.index(old)] = row
            else:
                rows.append(row)
            try:
                store.save_categories(kind, cats, True)
                store.save_user_rows_and_colors(kind, rows, ident, targets)
            except OSError:
                if image is not None:
                    if previous is None:
                        path.unlink(missing_ok=True)
                    else:
                        path.write_bytes(previous)
                raise
        return web.json_response(dict(row,color_targets=targets) if kind in COLOR_KINDS else row)
    except (ValueError, KeyError, TypeError, AttributeError, OSError, Image.DecompressionBombError) as exc:
        return error(exc)

@routes.post("/anima_style_selector/delete")
@routes.post("/anima_preset_selector/{preset_type}/delete")
async def delete(request):
    kind = kind_of(request)
    try:
        d = await request.json()
        ident = d.get("id")
        with LOCK:
            rows = store.user_rows(kind)
            old = next((p for p in rows if p["id"] == ident), None)
            if not old:
                raise web.HTTPNotFound()
            store.save_user_rows_and_colors(kind, [p for p in rows if p["id"] != ident], ident, [])
            store.set_favorite(kind, ident, True, False)
            try:
                (store.user_folder(kind) / "previews" / old["image"]).unlink(missing_ok=True)
            except OSError as exc:
                print(f"[Anima Preset Selector] {exc}")
        return web.json_response({"ok": True})
    except (ValueError, AttributeError, OSError) as exc:
        return error(exc)
