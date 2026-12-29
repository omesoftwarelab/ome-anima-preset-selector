"""Join Anima preset outputs without modifying their tag content."""
import re

# Order of the generated prompt, not the order in which wires were attached.
TAG_FIELDS = (
    "quality", "style", "character", "outfit", "accessory", "expression",
    "pose", "camera", "framing", "composition", "effects", "background", "lighting",
)
PRESET_FIELDS = frozenset((
    "style", "outfit", "accessory", "expression", "pose", "camera", "framing", "composition", "effects", "background", "lighting",
))
# The existing preset JSON uses a blank line between tags and prose.
PARAGRAPH_BREAK = re.compile(r"\n[ \t]*\n(?:[ \t]*\n)*")

def normalize(value):
    if value is None:
        return ""
    return value.replace("\r\n", "\n").replace("\r", "\n").strip()

def build_prompt(**values):
    tags = []
    prose = []
    for field in TAG_FIELDS:
        raw = values.get(field)
        # Accessory snapshots are ordered independent presets. A STRING from
        # an individual selector is also supported.
        items = raw if field == "accessory" and isinstance(raw, (list, tuple)) else [raw]
        for item in items:
            value = normalize(item)
            if not value:
                continue
            if field in PRESET_FIELDS:
                parts = PARAGRAPH_BREAK.split(value, maxsplit=1)
                value = parts[0]
                if len(parts) == 2 and parts[1].strip():
                    prose.append(parts[1].strip())
            # Preserve the original tag content and ordering.
            value = value.strip(" ,\t\r\n")
            if value:
                tags.append(value)
    natural_text = normalize(values.get("natural_text"))
    if natural_text:
        prose.append(natural_text)
    tag_text = ", ".join(tags)
    return "\n\n".join(part for part in (tag_text, *prose) if part)

class AnimaPromptBuilder:
    @classmethod
    def INPUT_TYPES(cls):
        # Selectors are optional input sockets. The other three inputs
        # are editable text widgets and may also be converted into sockets.
        inputs = {}
        for field in (*(f for f in TAG_FIELDS if f != "accessory"), "natural_text", "accessory"):
            options = {"default": ""}
            if field in PRESET_FIELDS:
                options["forceInput"] = True
            else:
                options["multiline"] = True
            inputs[field] = ("STRING", options)
        return {"required": {}, "optional": inputs}

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("prompt",)
    FUNCTION = "compose"
    CATEGORY = "OME Anima"

    def compose(self, quality="", style="", character="", outfit="",
                expression="", pose="", camera="", background="",
                lighting="", natural_text="", accessory="", framing="", composition="", effects=""):
        return (build_prompt(
            quality=quality, style=style, character=character,
            outfit=outfit, expression=expression, pose=pose,
            camera=camera, framing=framing, composition=composition, effects=effects, background=background, lighting=lighting,
            natural_text=natural_text, accessory=accessory,
        ),)
