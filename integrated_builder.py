"""Compact all-in-one builder, using a serialized prompt snapshot."""
import json
from .prompt_builder import build_prompt, PRESET_FIELDS
from .color_tools import apply_colors

STATE_TYPE = "ANIMA_PRESET_STATE"
TEXT_FIELDS = ("quality", "character", "natural_text")
ACCESSORY_STATE_TYPE = "ANIMA_ACCESSORY_STATE"

def validate_accessories(rows):
    if not isinstance(rows, list):
        raise ValueError("accessory: 配列で指定してください")
    ids = set()
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("prompt"), str):
            raise ValueError("accessory: プロンプトが不正です")
        ident = row.get("id")
        key = (row.get("custom") is True, ident) if isinstance(ident, str) else None
        if not isinstance(ident, str) or not ident.strip() or key in ids:
            raise ValueError("accessory: IDが不正または重複しています")
        ids.add(key)
        if "style" in row and not isinstance(row["style"], str):
            raise ValueError("accessory: 名前が不正です")
        apply_colors(row)  # validate optional color snapshot without mutating it
    return rows

def decode_accessories(state):
    if not isinstance(state, str) or len(state) > 500_000:
        raise ValueError("装飾品設定のJSON文字列が不正です")
    try:
        rows = json.loads(state)
    except (ValueError, TypeError) as exc:
        raise ValueError("装飾品設定のJSONが不正です") from exc
    return validate_accessories(rows)


def decode_state(state):
    if not isinstance(state, str):
        raise ValueError("プリセット設定はJSON文字列で指定してください")
    if len(state) > 500_000:
        raise ValueError("プリセット設定が大きすぎます")
    try:
        data = json.loads(state)
    except (ValueError, TypeError) as exc:
        raise ValueError("プリセット設定のJSONが不正です") from exc
    if not isinstance(data, dict):
        raise ValueError("プリセット設定はJSONオブジェクトで指定してください")
    values = {}
    for name in TEXT_FIELDS:
        value = data.get(name, "")
        if not isinstance(value, str):
            raise ValueError(f"{name}: 文字列を指定してください")
        values[name] = value
    selected = data.get("selected", {})
    if not isinstance(selected, dict):
        raise ValueError("selected はJSONオブジェクトで指定してください")
    for kind in PRESET_FIELDS:
        row = selected.get(kind)
        if row is None:
            continue
        if kind == "accessory":
            values[kind] = [apply_colors(item) for item in validate_accessories(row)]
            continue
        if not isinstance(row, dict) or not isinstance(row.get("prompt"), str):
            raise ValueError(f"{kind}: プロンプトが不正です")
        values[kind] = apply_colors(row) if kind == "outfit" else row["prompt"]
    return values

class AnimaIntegratedPromptBuilder:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"state": (STATE_TYPE, {"default": "{}"})}}

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("prompt",)
    FUNCTION = "compose"
    CATEGORY = "OME Anima"

    @classmethod
    def VALIDATE_INPUTS(cls, state):
        try:
            decode_state(state)
        except ValueError as exc:
            return str(exc)
        return True

    def compose(self, state):
        return (build_prompt(**decode_state(state)),)
