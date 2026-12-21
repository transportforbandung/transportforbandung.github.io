# Writing a blog post

Each post is one Markdown file in this folder. When you push it to `main`, the
"Build Blog" GitHub Action makes the page, adds it to the list on /blog and to
`sitemap.xml`. You never edit `blog/*.html` or the blog list in `data/content.json`:
they are overwritten on every build.

## 1. Create the file

The file name becomes the address, so use lowercase words joined by `-`:
`_blog/nama-artikel-baru.md` → https://transportforbandung.org/blog/nama-artikel-baru

## 2. Fill in the header

```yaml
---
title: "Judul Artikel"
date: 2026-12-21
author: "Transport for Bandung"
description: "One or two sentences. Used by search engines and link previews."
keywords: ["bandung", "transportasi umum"]
image: "/assets/blog/foto-utama.png"
image_alt: "What the photo shows"
---
```

Optional fields:

| Field | What it does |
|---|---|
| `excerpt` | Text on the /blog card, if it should differ from `description` |
| `lead` | A smaller opening paragraph under the date |
| `thumbnail`, `thumbnail_alt` | Card image. Default: `/assets/blog/thumb/<image name>.webp` if it exists, else `image` |
| `updated` | Date of a later revision (YYYY-MM-DD) |
| `hidden: true` | Builds the page but keeps it off /blog and the sitemap (drafts) |

## 3. Write the text

```markdown
A paragraph. Leave an empty line between paragraphs.

## Section heading
### Smaller heading

*italic*, **bold**, [a link](https://example.com)

1. Numbered item
2. Numbered item

- Bullet item

![What the photo shows](/assets/blog/foto.png)
Caption on the very next line, may contain [links](https://example.com).
```

Put images in `assets/blog/`. For the /blog card, also add an 800px-wide WebP
copy in `assets/blog/thumb/` with the same name; without it the card loads the
full-size image and the build prints a reminder.

## Preview on your computer

```sh
npm install
npm run build:blog
python -m http.server 8000
```

Then open http://localhost:8000/blog. The build lists any missing fields under "Check these".
