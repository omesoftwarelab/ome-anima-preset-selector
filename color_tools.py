"""Explicit color bindings for apparel and accessories; no prompt inference at runtime."""
import re

COLOR_OPTIONS = (
    ("white","白"), ("black","黒"), ("gray","グレー"), ("red","赤"),
    ("blue","青"), ("navy blue","紺"), ("light blue","水色"), ("green","緑"),
    ("yellow","黄"), ("orange","オレンジ"), ("pink","ピンク"), ("purple","紫"),
    ("brown","茶"), ("beige","ベージュ"), ("cream","クリーム"),
    ("gold","金"), ("silver","銀"),
)
COLOR_VALUES = frozenset(v for v, _ in COLOR_OPTIONS)
COLOR_KINDS = ("outfit", "accessory")
PARAGRAPH = re.compile(r"\r?\n[ \t]*\r?\n")
SAFE_ID = re.compile(r"[a-zA-Z0-9_-]{1,80}")

def split_prompt(prompt):
    m = PARAGRAPH.search(prompt)
    return (prompt[:m.start()], prompt[m.start():]) if m else (prompt, "")

def tag_parts(prompt):
    # Split only at top-level commas. Preserve escaped commas and weighted expressions.
    head, tail = split_prompt(prompt)
    chunks = []
    start = depth = 0
    escaped = False
    for i, ch in enumerate(head):
        if escaped:
            escaped = False
            continue
        if ch == "\\":
            escaped = True
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth = max(0, depth - 1)
        elif ch == "," and not depth:
            chunks.append(head[start:i])
            start = i + 1
    chunks.append(head[start:])
    return chunks, tail

def validate_targets(targets, prompt=None):
    if not isinstance(targets, list) or len(targets) > 40:
        raise ValueError("色指定対象は40件以下の配列で指定してください")
    if prompt is not None and not isinstance(prompt, str):
        raise ValueError("プロンプトが不正です")
    tags = {x.strip() for x in tag_parts(prompt)[0]} if prompt is not None else None
    ids, labels, used, result = set(), set(), set(), []
    for target in targets:
        if not isinstance(target, dict):
            raise ValueError("色指定対象が不正です")
        ident, label, bindings = target.get("id"), target.get("label"), target.get("bindings")
        if (not isinstance(ident,str) or not SAFE_ID.fullmatch(ident) or ident in ids
                or not isinstance(label,str) or not label.strip() or len(label)>120
                or not isinstance(bindings,list) or not 1<=len(bindings)<=12):
            raise ValueError("色指定対象の名前や設定を確認してください")
        normalized_label=label.strip().casefold()
        if normalized_label in labels:
            raise ValueError("同じ色指定対象名が重複しています。同じ対象のタグは1項目にまとめてください")
        ids.add(ident);labels.add(normalized_label)
        clean=[]
        for b in bindings:
            if not isinstance(b,dict):
                raise ValueError("色指定タグが不正です")
            tag, template=b.get("tag"),b.get("template")
            if (not isinstance(tag,str) or not tag.strip() or len(tag)>1000 or tag!=tag.strip()
                    or tag in used or (tags is not None and tag not in tags)
                    or not isinstance(template,str) or len(template)>1200 or template.count("{color}")!=1
                    or "{" in template.replace("{color}","") or "}" in template.replace("{color}","")
                    or "\n" in template or "\r" in template
                    or len(tag_parts(template)[0])!=1):
                raise ValueError(f"色指定タグが不正、重複、またはプロンプトに存在しません: {tag}")
            used.add(tag)
            clean.append({"tag":tag,"template":template})
        result.append({"id":ident,"label":label.strip(),"bindings":clean})
    return result

def apply_colors(row):
    prompt=row["prompt"]
    colors=row.get("colors",{})
    if not isinstance(colors,dict):
        raise ValueError("色指定はオブジェクトで指定してください")
    if not colors:
        return prompt
    targets=validate_targets(row.get("color_targets",[]),prompt)
    by_id={t["id"]:t for t in targets}
    replacements={}
    for ident,color in colors.items():
        if ident not in by_id or not isinstance(color,str) or (color and color not in COLOR_VALUES):
            raise ValueError("色指定の対象または色が不正です")
        if not color:
            continue
        for binding in by_id[ident]["bindings"]:
            replacements[binding["tag"]]=binding["template"].replace("{color}",color)
    if not replacements:
        return prompt
    parts,tail=tag_parts(prompt)
    for i,part in enumerate(parts):
        tag=part.strip()
        if tag in replacements:
            leading=part[:len(part)-len(part.lstrip())]
            trailing=part[len(part.rstrip()):]
            parts[i]=leading+replacements[tag]+trailing
    return ",".join(parts)+tail
