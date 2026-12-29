# OME Anima Preset Selector

Anima向けのプロンプトを、サンプル画像を見ながら組み立てられるComfyUIカスタムノードです。

A visual prompt builder for Anima in ComfyUI. Browse image-based presets, combine them with your own text, and preview the resulting prompt before generation.

## 主な機能 / Features

- 11種類のプリセット選択 / 11 preset groups
- サムネイル一覧・画像拡大・名前やタグによる検索 / Visual gallery, image enlargement and search
- カテゴリ・お気に入り・標準と自作の絞り込み / Categories, favorites and built-in/custom filters
- 自作プリセットの登録・編集・削除 / Create, edit and delete custom presets
- 衣装・小物の個別色指定（対応するタグのみ） / Per-item colors for supported clothing and accessories
- 装飾品の複数選択 / Multiple accessory selection
- 生成前のリアルタイムプロンプト表示・コピー / Live prompt preview and copying
- テキスト欄の縦方向リサイズとワークフローへの保存 / Resizable text areas with saved heights

## プリセット / Preset groups

| 日本語 | English |
| --- | --- |
| 画風 | Style |
| 服装 | Outfit |
| 表情 | Expression |
| 姿勢・動作 | Pose |
| 視点 | Camera angle |
| 撮影範囲 | Framing |
| 画面構成 | Composition |
| 特殊効果 | Effects |
| 背景 | Background |
| 照明 | Lighting |
| 装飾品 | Accessories |

視点と撮影範囲は独立して選択できます。例えば、真横の視点と全身の撮影範囲を組み合わせられます。

Camera angle and framing can be selected independently, for example, a side view with full-body framing.

## インストール / Installation

ComfyUIフォルダで以下を実行し、ComfyUIを再起動します。

Run the following commands from the ComfyUI directory and restart ComfyUI.

```sh
cd custom_nodes
git clone https://github.com/omesoftwarelab/ome-anima-preset-selector.git
```

画像生成には別途Animaなどのモデルと生成用ワークフローが必要です。本ノードはプロンプトを組み立てるもので、モデルのダウンロードや画像生成は行いません。

An image generation model such as [Anima](https://huggingface.co/circlestone-labs/Anima) and a generation workflow are required separately. This extension builds text prompts; it does not download models or generate images itself.

## 使い方 / Usage

1. ノードカテゴリ **OME Anima** から **OME Anima Prompt Builder** を追加します。
2. 品質タグと人物・容姿を入力し、必要なプリセットを選択します。未選択の項目は省略されます。
3. 必要に応じて衣装・装飾品の色や自然文を指定します。
4. 生成プロンプト欄で結果を確認し、`prompt` 出力を CLIP Text Encode などの文字列入力につなぎます。

1. Add **OME Anima Prompt Builder** from the **OME Anima** node category.
2. Enter quality and character tags and select the desired presets. Unselected groups are omitted.
3. Optionally configure clothing/accessory colors and enter natural-language descriptions.
4. Review the live prompt and connect the `prompt` output to a string input, such as CLIP Text Encode.

個別のプリセット選択ノードと **OME Anima Basic Prompt Builder** も利用できます。

Standalone preset selector nodes and **OME Anima Basic Prompt Builder** are also available.

## データ管理 / Data management

- `data/` — 標準プリセット・カテゴリ・サムネイル / Built-in presets, categories and previews
- `user_data/` — 自作プリセット・お気に入りなどのローカルデータ / Local custom presets and favorites

自作データは標準プリセットと分離されており、Gitの管理対象外です。

Custom data is stored separately from built-in presets and excluded from Git.

## ライセンス / License

- ソースコードと標準プリセットのJSONデータ / Source code and built-in JSON preset data: [MIT License](LICENSE)
- 同梱の生成サンプル画像 / Bundled generated preview images: [CC0 1.0 Universal](LICENSE-ASSETS)

Anima本体や外部モデルのライセンスはそれぞれの配布元に従います。

Anima and other external models retain their own licenses.
