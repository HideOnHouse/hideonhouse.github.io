# hideonhouse.github.io

Static bilingual (KO/EN) portfolio. Plain HTML, CSS and ES modules; the HTML is generated from `data/content-v2.json`.

## Build

```
node tools/build.mjs        # writes index.html, work/*/index.html, 404.html, sitemap.xml, tools/og/index.html
python -m http.server 8791  # serve the folder, then:
node tools/og.mjs           # assets/og.png
node tools/icons.mjs        # favicon.ico, assets/apple-touch-icon.png
node tools/links.mjs        # link check
node tools/qa.mjs qa 0      # console / overflow / widget sweep
```

The Chrome tools look for Chrome or Edge in the usual install folders; set `CHROME_PATH` to override.

## Optional fields (null = not rendered)

Fill these in `data/content-v2.json` when they can be published. While a field is null, nothing for it is rendered.

| Field | Shape | Effect while null |
|---|---|---|
| `profile.display_name` | string | The handle is shown everywhere. |
| `profile.photo`, `profile.photo_alt` | path, `{ko, en}` | No photo. |
| `profile.links.linkedin` | full URL | Hidden. |
| `profile.links.resume_pdf` | path or URL | Hidden. |
| `profile.links.email` | string | Hidden. Intentionally null: do not publish an email. |
| `talks[].exact_title` | `{ko, en}` | The descriptive title is shown. |
| `education` | `[{ school: {ko,en}, degree: {ko,en}, start, end }]` | Section hidden. |

`linkedin` and `resume_pdf` render in the contact block only when filled.
