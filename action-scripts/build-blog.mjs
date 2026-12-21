// Builds the blog from Markdown.
//   _blog/<slug>.md       one post: front matter + Markdown body (files starting with "_" are skipped)
//   _blog/_template.html  page layout shared by every post
// Writes:
//   blog/<slug>.html                 one page per post
//   data/content.json  "blog"        the list shown on /blog (module/content.js)
//   sitemap.xml        /blog/ URLs   one entry per listed post
// Run: npm install && npm run build:blog

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { Marked } from 'marked';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = path.join(ROOT, '_blog');
const OUTPUT_DIR = path.join(ROOT, 'blog');
const CONTENT_FILE = path.join(ROOT, 'data', 'content.json');
const SITEMAP_FILE = path.join(ROOT, 'sitemap.xml');
const SITE = 'https://transportforbandung.org';
const DEFAULT_IMAGE = '/assets/peta-fdtb-snippet.png';
const DEFAULT_AUTHOR = 'Transport for Bandung';

const problems = [];
const warn = (file, message) => problems.push(`${file}: ${message}`);

const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// YAML turns 2025-05-03 into a Date; keep it as the text "2025-05-03"
const toDateString = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim());

const formatDate = (date) => new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${date}T00:00:00Z`));

const absoluteUrl = (url) => (/^https?:\/\//.test(url) ? url : `${SITE}${url}`);

// Markdown: an image with text on the very next line becomes a captioned figure
//   ![Alt text](/assets/blog/photo.png)
//   Caption, may contain [links](https://example.com).
const marked = new Marked({
    gfm: true,
    renderer: {
        image({ href, text }) {
            return `<img class="img-blog" src="${escapeHtml(href)}" alt="${escapeHtml(text)}" loading="lazy">`;
        },
        paragraph({ tokens }) {
            if (tokens[0]?.type === 'image') {
                const image = this.parser.parseInline([tokens[0]]);
                const caption = this.parser.parseInline(tokens.slice(1)).trim();
                return `<figure class="post-figure">\n${image}\n${caption ? `<figcaption class="text-muted">${caption}</figcaption>\n` : ''}</figure>\n`;
            }
            return `<p>${this.parser.parseInline(tokens)}</p>\n`;
        },
    },
});

const indent = (html, spaces) => html.trim().split('\n').map((line) => (line ? ' '.repeat(spaces) + line : line)).join('\n');

// {{name}} is escaped, {{{name}}} is inserted as HTML
function fillTemplate(template, values) {
    return template
        .replace(/\{\{\{(\w+)\}\}\}/g, (_, key) => values[key] ?? '')
        .replace(/\{\{(\w+)\}\}/g, (_, key) => escapeHtml(values[key]));
}

function readPost(file) {
    const slug = path.basename(file, '.md');
    const { data, content } = matter(fs.readFileSync(file, 'utf8'));
    const post = {
        slug,
        title: String(data.title ?? '').trim(),
        date: toDateString(data.date),
        updated: data.updated ? toDateString(data.updated) : '',
        author: String(data.author ?? DEFAULT_AUTHOR).trim(),
        description: String(data.description ?? '').trim(),
        excerpt: String(data.excerpt ?? '').trim(),
        keywords: Array.isArray(data.keywords) ? data.keywords : String(data.keywords ?? '').split(',').map((k) => k.trim()).filter(Boolean),
        image: data.image ? String(data.image) : '',
        imageAlt: String(data.image_alt ?? '').trim(),
        thumbnail: data.thumbnail ? String(data.thumbnail) : '',
        thumbnailAlt: String(data.thumbnail_alt ?? '').trim(),
        lead: String(data.lead ?? '').trim(),
        hidden: data.hidden === true,
        markdown: content,
    };
    const name = `_blog/${slug}.md`;
    if (!/^[a-z0-9-]+$/.test(slug)) warn(name, 'file name should use only a-z, 0-9 and "-" (it becomes the URL)');
    if (!post.title) warn(name, 'missing "title"');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date)) warn(name, 'missing or wrong "date" (use YYYY-MM-DD)');
    if (!post.description) warn(name, 'missing "description"');
    if (!post.image && !post.hidden) warn(name, 'no "image": the share preview uses the default image');
    if (post.image && !post.imageAlt) warn(name, '"image" has no "image_alt"');
    return post;
}

// A card image for /blog: "thumbnail", else assets/blog/thumb/<name>.webp if it exists, else "image"
function cardImage(post) {
    if (post.thumbnail) return { src: post.thumbnail, alt: post.thumbnailAlt || post.imageAlt };
    if (!post.image) return undefined;
    const guess = `/assets/blog/thumb/${path.basename(post.image, path.extname(post.image))}.webp`;
    if (fs.existsSync(path.join(ROOT, guess))) return { src: guess, alt: post.imageAlt };
    warn(`_blog/${post.slug}.md`, `no thumbnail; the /blog card loads the full image (add ${guess} or set "thumbnail")`);
    return { src: post.image, alt: post.imageAlt };
}

function buildPage(template, post) {
    const url = `${SITE}/blog/${post.slug}`;
    const imageUrl = absoluteUrl(post.image || DEFAULT_IMAGE);
    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        headline: post.title,
        description: post.description,
        image: imageUrl,
        datePublished: post.date,
        ...(post.updated ? { dateModified: post.updated } : {}),
        author: { '@type': post.author === DEFAULT_AUTHOR ? 'Organization' : 'Person', name: post.author },
        publisher: { '@type': 'Organization', name: 'Transport for Bandung' },
    };
    return fillTemplate(template, {
        slug: post.slug,
        title: post.title,
        description: post.description,
        author: post.author,
        keywords: post.keywords.join(', '),
        date: post.date,
        dateText: formatDate(post.date),
        url,
        imageUrl,
        imageAlt: post.image ? post.imageAlt : 'Transport for Bandung',
        // "</" would end the <script> early
        jsonLd: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        lead: post.lead ? `            <p class="post-lead">${marked.parseInline(post.lead)}</p>` : '',
        body: indent(marked.parse(post.markdown), 16),
    });
}

function updateContentList(posts) {
    const content = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'));
    content.collections ??= {};
    content.collections.blog = {
        title: 'Blog',
        about: 'Generated from _blog/*.md by action-scripts/build-blog.mjs. Edit the posts, not this list.',
        items: posts.map((post) => {
            const image = cardImage(post);
            return {
                title: post.title,
                href: `/blog/${post.slug}`,
                date: post.date,
                ...(image ? { image } : {}),
                description: post.excerpt || post.description,
                ...(post.hidden ? { hidden: true } : {}),
            };
        }),
    };
    fs.writeFileSync(CONTENT_FILE, `${JSON.stringify(content, null, 2)}\n`);
}

function updateSitemap(posts) {
    if (!fs.existsSync(SITEMAP_FILE)) return;
    let xml = fs.readFileSync(SITEMAP_FILE, 'utf8');
    // Drop the old post entries (not the /blog page itself), then add one per listed post
    xml = xml.replace(/[ \t]*<url>\s*<loc>[^<]*\/blog\/[^<]+<\/loc>[\s\S]*?<\/url>\r?\n?/g, '');
    const entries = posts.filter((post) => !post.hidden).map((post) => [
        '      <url>',
        `            <loc>${SITE}/blog/${post.slug}</loc>`,
        `            <lastmod>${post.updated || post.date}</lastmod>`,
        '            <changefreq>never</changefreq>',
        '            <priority>0.6</priority>',
        '      </url>',
    ].join('\n')).join('\n');
    xml = xml.replace(/<\/urlset>/, `${entries}\n</urlset>`);
    fs.writeFileSync(SITEMAP_FILE, xml);
}

function main() {
    const template = fs.readFileSync(path.join(SOURCE_DIR, '_template.html'), 'utf8');
    const posts = fs.readdirSync(SOURCE_DIR)
        .filter((name) => name.endsWith('.md') && !name.startsWith('_'))
        .map((name) => readPost(path.join(SOURCE_DIR, name)))
        .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    for (const post of posts) {
        fs.writeFileSync(path.join(OUTPUT_DIR, `${post.slug}.html`), buildPage(template, post));
    }
    updateContentList(posts);
    updateSitemap(posts);

    // Pages in blog/ without a matching .md are left alone, but reported
    const known = new Set(posts.map((post) => `${post.slug}.html`));
    for (const name of fs.readdirSync(OUTPUT_DIR)) {
        if (name.endsWith('.html') && !known.has(name)) warn(`blog/${name}`, 'has no _blog/*.md source; it was not changed');
    }

    console.log(`Built ${posts.length} posts (${posts.filter((p) => !p.hidden).length} listed).`);
    if (problems.length) console.warn(`\nCheck these:\n- ${problems.join('\n- ')}`);
}

main();
