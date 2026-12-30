from . import nodes
from .prompt_builder import AnimaPromptBuilder
from .integrated_builder import AnimaIntegratedPromptBuilder
NODE_CLASS_MAPPINGS = {
    f"Anima{name}Selector": getattr(nodes, f"Anima{name}Selector")
    for name in ("Style", "Pose", "Outfit", "Expression", "Camera", "Framing", "Composition", "Effects", "Background", "Lighting", "Accessory")
}
NODE_DISPLAY_NAME_MAPPINGS = {
    key: "OME " + key.replace("Anima", "Anima ").replace("Selector", " Selector")
    for key in NODE_CLASS_MAPPINGS
}
NODE_CLASS_MAPPINGS["AnimaPromptBuilder"] = AnimaPromptBuilder
NODE_DISPLAY_NAME_MAPPINGS["AnimaPromptBuilder"] = "OME Anima Basic Preset Selector"
NODE_CLASS_MAPPINGS["AnimaIntegratedPromptBuilder"] = AnimaIntegratedPromptBuilder
NODE_DISPLAY_NAME_MAPPINGS["AnimaIntegratedPromptBuilder"] = "OME Anima Preset Selector"
WEB_DIRECTORY = "./js"

# Migrate each catalogue independently; malformed files remain untouched and can be repaired.
from . import preset_store
for _kind in preset_store.KINDS:
    try:
        preset_store.migrate(_kind)
    except (OSError, ValueError) as _exc:
        print(f"[Anima Preset Selector] {_kind}: migration failed: {_exc}")
