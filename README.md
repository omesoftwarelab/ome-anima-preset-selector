# OME Anima Preset Selector

[日本語](README.ja.md)

A visual preset selector for Anima in ComfyUI. Browse image-based presets, combine them with your own text, and preview the resulting prompt before generating an image.

## Features

- 11 preset groups.
- Thumbnail gallery, enlarged previews, and search by name or tag.
- Categories, favorites, and filters for built-in and custom presets.
- Create, edit, and delete your own presets.
- Individual color settings for supported clothing and accessory tags.
- Multiple accessory selection.
- Live prompt preview and a copy button.
- Vertically resizable text areas with heights saved in the workflow.

## Preset groups

| Preset group |
| --- |
| Style |
| Outfit |
| Expression |
| Pose |
| Camera angle |
| Framing |
| Composition |
| Effects |
| Background |
| Lighting |
| Accessories |

Camera angle and framing can be selected independently. For example, you can combine a side view with full-body framing.

## Installation

Run the following commands from your ComfyUI directory:

```sh
cd custom_nodes
git clone https://github.com/omesoftwarelab/ome-anima-preset-selector.git
```

Restart ComfyUI after installation.

An image generation model such as [Anima](https://huggingface.co/circlestone-labs/Anima) and a generation workflow are required separately. This extension builds text prompts; it does not download models or generate images itself.

## Usage

1. Add **OME Anima Preset Selector** from the **OME Anima** node category.
2. Enter quality tags and character descriptions, then select the desired presets. Unselected groups are omitted.
3. Optionally configure clothing and accessory colors and enter natural-language descriptions.
4. Review the live prompt and connect the `prompt` output to a string input, such as CLIP Text Encode.

Standalone preset selector nodes and **OME Anima Basic Preset Selector** are also available.

## Data management

- `data/`: Built-in presets, categories and preview images.
- `user_data/`: Local custom presets, favorites and other user data.

Custom data is stored separately from built-in presets and excluded from Git.

## License

- Source code and built-in JSON preset data: [MIT License](LICENSE).
- Bundled generated preview images: [CC0 1.0 Universal](LICENSE-ASSETS).

Anima and other external models retain their own licenses.
