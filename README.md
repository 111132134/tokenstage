# TokenStage

Edit a small color palette, try it on an exhibition ticket, and check every text/background combination before exporting CSS or design tokens. Open [index.html](index.html) locally in a modern browser. Keep the HTML, CSS and both scripts together. No build, server or network connection is required.

[中文说明](#中文说明)

![TokenStage showing a six-color palette, the Tidal Forms ticket and a WCAG contrast matrix](docs/preview.png)

## Pick colors from an image

Choose **From image** and open a local PNG or JPEG up to 16 MiB. Tick the colors you want in the preview. Add colors keeps the current tokens and ticket roles. Replace palette needs at least two selections and sets the darkest and lightest colors as foreground and background. Either action takes one undo step. Cancel or press Escape to leave the palette unchanged.

![Six colors sampled from a landscape with their estimated shares](docs/image-preview.png)

The browser decodes the image locally. TokenStage samples up to 384 pixels on the long edge, skips fully transparent pixels and weights other pixels by opacity. A weighted RGB clustering pass merges similar colors and returns up to eight groups. Groups below 0.5% are omitted to reduce edge noise. Percentages are approximate and may not sum to 100%. Small details can disappear, and JPEG compression can shift colors slightly. The app releases the decoded bitmap after sampling and clears the thumbnail on close. No image is saved or sent.

## A ticket that needs darker type

Import [letterpress.css](examples/letterpress.css) or [letterpress.tokens.json](examples/letterpress.tokens.json). Both set up the same four colors. Vermilion text on parchment gives **2.66∶1**. Apply the proposed `#b15332` to reach 4.51∶1, or choose the charcoal row and parchment column to keep vermilion unchanged. Applying a suggestion edits the named token everywhere it appears. Undo restores the previous palette.

- Click a color strip to use the browser picker, or edit a name or six-digit hex value directly. Escape restores the last valid field value.
- Use the matrix row for foreground and column for background. Tab to the selected cell, move with the arrow keys and press Enter or Space. The two text roles swap if you select the same token for both.
- Export before closing or reloading. Changes and up to 80 undo steps live in memory only. Imports replace the palette after validation. The preview keeps its roles when all three names exist in the new file. Otherwise it uses the first two colors for text and paper and the third (or first) for artwork. Role choices are not written into token files.

## Contrast and interchange

[WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum) text contrast uses relative luminance in sRGB. Normal text needs 4.5 for AA or 7 for AAA. Large text needs 3 or 4.5 respectively. The UI truncates the displayed ratio to two decimals and grades the full value. Artwork and physical print conditions fall outside this check. The ticket and barcode are illustrative.

For a failing pair, TokenStage mixes the foreground toward black and white in 255 steps per direction. It compares the first passing 8-bit sample on each path and keeps the smaller RGB distance. This is a practical starting point, with no claim of perceptual optimality.

- Files up to 64 KiB, 2–12 opaque colors. Unique, case-sensitive names match `[A-Za-z][A-Za-z0-9_-]{0,31}`.
- CSS accepts one `:root` rule with `--name: #rrggbb;` declarations. The final semicolon is optional. Comments, other rules and functions are unsupported.
- JSON supports a flat subset of the [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/) and [color module](https://www.designtokens.org/tr/2025.10/color/). Set `$type` to `color` per token or at the root. Each `$value` has `colorSpace: "srgb"` and three numeric `components` from 0 to 1, rounded to the nearest 8-bit channel on import. Optional `alpha` must equal 1. Optional `hex` must agree with the rounded channels. Nested groups, aliases, metadata and extra fields are rejected.

## 中文说明

把项目下载到本地，保留文件结构，直接打开 [index.html](index.html)。页面可切换中英文，离线运行，无需安装依赖。点击色块打开取色器，也可以直接改名称和六位色值。按 Esc 恢复该字段上次有效的值。

点击「图片取色」，打开不超过 16 MiB 的 PNG 或 JPEG，勾选预览中要保留的颜色。「追加颜色」会保留现有色板和门票配色。「替换色板」至少要选两色，默认用最深色做前景、最浅色做背景。两种操作都能一步撤销。按 Esc 或取消可退出预览。

图片只在本机浏览器里处理。采样图长边最多 384 像素，全透明像素跳过，其他像素按不透明度加权。合并相近颜色后最多显示八组，省略占比低于 0.5% 的零星过渡色。占比是估算值，加总可能不等于 100%。很小的细节可能漏掉，JPEG 压缩也可能造成轻微色差。取色后会释放解码位图，关闭预览时清空缩略图，不保存或上传图片。

导入 [示例 CSS](examples/letterpress.css) 或 [示例 JSON](examples/letterpress.tokens.json)，就能看到朱红色文字印在米色票面上的效果。两者对比度只有 2.66∶1。将前景改为建议的 `#b15332`，对比度升到 4.51∶1。应用建议会同步更改所有使用该颜色的位置。想保留朱红色，可以在矩阵里选 `charcoal` 行、`parchment` 列。

矩阵里行代表前景，列代表背景。按 Tab 进入当前选中的格子，用方向键移动，回车或空格应用。按 WCAG 2.2，正文 AA 和 AAA 分别要求 4.5 和 7，大字分别要求 3 和 4.5。界面截取两位小数，按完整数值判断。修正建议分别向黑、白混色，每个方向取 255 步，比较各自首次达标的颜色，选择 RGB 距离较近的一个。结果仅适用于屏幕文字配色，不评估装饰图案和实物印刷效果。

关闭或刷新前请导出。色板和最多 80 步撤销记录只保留在当前页面。成功导入会替换整张色板，解析失败会保留原内容。文件只记录名称和颜色。导入时若能按名称匹配当前三个角色，就沿用原选择，否则前两色分别用于前景和背景，第三色用于图案。只有两色时图案沿用第一色。

- 文件上限 64 KiB，支持 2 至 12 个不透明颜色。名称区分大小写，限 1 至 32 位，以英文字母开头，可含英文字母、数字、连字符和下划线。
- CSS 只接受一个 `:root` 规则块，声明写作 `--name: #rrggbb;`。末尾分号可省略，不接受注释、函数和其他规则。
- JSON 支持 DTCG 2025.10 单层颜色令牌。在根或各令牌上声明 `$type` 为 `color`。`$value` 的 `colorSpace` 须为 `srgb`，`components` 包含三个 0 至 1 的数值，导入时四舍五入到 8 位。可选的 `alpha` 必须是 1，`hex` 必须与量化结果一致。不接受嵌套分组、别名、元数据或额外字段。

## Tests / 测试

Run from the project directory with Node.js 20 or later. 在项目目录运行以下命令，检查图片取色、对比度、修正建议、格式往返、异常输入和示例文件。

```sh
node --test
```

[MIT](LICENSE) · #deClaude
