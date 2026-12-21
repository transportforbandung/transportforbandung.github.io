// module/content.js
// Fills page elements from /data/content.json. Mark an element with
//   data-collection="<collection id>" data-render="<renderer name>"
// and the matching renderer below builds its content. Add a renderer to
// show a collection a new way (for example a blog list).
(function () {
  const CONTENT_URL = '/data/content.json';

  // Small DOM builder: el('a', { href: '/x', class: 'y' }, 'text', childNode)
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (value === undefined || value === null || value === false) continue;
      node.setAttribute(name, value === true ? '' : value);
    }
    for (const child of children) {
      if (child === undefined || child === null) continue;
      node.append(child);
    }
    return node;
  }

  // "2026-11" or "2026-11-05" -> { year: "2026", month: "November", full: "5 November 2026" }
  function partsOf(date) {
    const [year, month = '1', day] = String(date || '').split('-');
    const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day || 1)));
    if (Number.isNaN(parsed.getTime())) return { year: '', month: '', full: '' };
    const format = (options) => new Intl.DateTimeFormat('id-ID', { ...options, timeZone: 'UTC' }).format(parsed);
    const monthName = format({ month: 'long' });
    return { year, month: monthName, full: day ? format({ day: 'numeric', month: 'long', year: 'numeric' }) : `${monthName} ${year}` };
  }

  // Links to files open in a new tab; links within the site do not
  function linkAttrs(item) {
    const isFile = /\.(pdf|zip|png|jpe?g|webp)$/i.test(item.href || '');
    return { href: item.href, target: isFile ? '_blank' : undefined };
  }

  function cardItem(item) {
    return el('a', linkAttrs(item),
      el('div', { class: 'icon-item' },
        item.image && el('img', { src: item.image.src, alt: item.image.alt || '', class: 'icon-img-wide', loading: 'lazy', decoding: 'async' }),
        el('p', { class: 'icon-caption-wide' }, item.title)));
  }

  // Icon that opens item.preview (a large image) in a popup; see main.js
  function iconItem(item, popupId) {
    const nodes = [];
    nodes.push(el('a', { href: item.preview ? item.preview.src : item.href, class: item.preview ? 'popup-link' : undefined, 'data-popup': item.preview ? popupId : undefined },
      el('div', { class: 'route-icon-item' },
        item.image && el('img', { src: item.image.src, alt: item.image.alt || '' }),
        el('p', {}, item.title))));
    if (item.preview) {
      const close = el('button', { type: 'button', class: 'popup-close-button', 'aria-label': 'Tutup' }, '\u00d7');
      nodes.push(el('div', { id: popupId, class: 'popup', role: 'dialog', 'aria-modal': 'true' },
        el('div', { class: 'popup-content' }, close,
          el('img', { src: item.preview.src, alt: item.preview.alt || '', loading: 'lazy', decoding: 'async' }))));
    }
    return nodes;
  }

  // Card with image, date, title and description, e.g. a blog post
  function contentCard(item) {
    return el('a', { class: 'content-card', href: item.href },
      item.image && el('img', { class: 'content-card-image', src: item.image.src, alt: item.image.alt || '', loading: 'lazy', decoding: 'async' }),
      el('div', { class: 'content-card-body' },
        item.date && el('time', { class: 'content-card-date', datetime: item.date }, partsOf(item.date).full),
        el('h2', { class: 'content-card-title' }, item.title),
        item.description && el('p', { class: 'content-card-text' }, item.description)));
  }

  const renderers = {
    // Logos in one grid that wraps to the screen (the collaborators)
    'logo-grid'(target, collection) {
      target.replaceChildren(...collection.items.map((item) => {
        const img = el('img', { src: item.image.src, alt: item.image.alt || item.title, title: item.title, loading: 'lazy', decoding: 'async' });
        return item.href ? el('a', { href: item.href }, img) : img;
      }));
    },

    // Large cards with image, title, "Oleh <source> pada <date>", text and a button (media coverage)
    'wide-cards'(target, collection) {
      target.replaceChildren(...collection.items.map((item) => el('a', { href: item.href, class: 'clickable-card' },
        el('div', { class: 'card-image' },
          item.image && el('img', { src: item.image.src, alt: item.image.alt || '', loading: 'lazy', decoding: 'async' })),
        el('div', { class: 'card-content' },
          el('h3', { class: 'card-title' }, item.title),
          (item.source || item.date) && el('p', { class: 'card-meta' },
            [item.source && `Oleh ${item.source}`, item.date && `pada ${partsOf(item.date).full}`].filter(Boolean).join(' ')),
          item.description && el('p', {}, item.description),
          el('div', { class: 'button-white' }, 'Baca Lebih Lanjut')))));
    },

    // A grid of cards, newest first (the blog list)
    'card-list'(target, collection) {
      target.replaceChildren(...collection.items.map(contentCard));
    },

    // The newest item's link, e.g. the "Unduh Peta" button
    'latest-link'(target, collection) {
      const latest = collection.items[0];
      if (latest) target.href = latest.href;
    },

    // The newest item's month and year, e.g. "November 2026"
    'latest-date'(target, collection) {
      const latest = collection.items[0];
      if (!latest) return;
      const { year, month } = partsOf(latest.date);
      target.textContent = `${month} ${year}`;
    },

    // Every item but the newest, grouped by year (the "Versi Sebelumnya" menu)
    'version-list'(target, collection) {
      const byYear = new Map();
      for (const item of collection.items.slice(1)) {
        const { year, month } = partsOf(item.date);
        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year).push(el('a', { href: item.href, target: '_blank', 'aria-label': item.title }, month));
      }
      target.replaceChildren(...[...byYear].map(([year, links]) =>
        el('div', { class: 'version-year' }, el('b', {}, year), el('span', { class: 'version-months' }, ...links))));
    },

    // One collapsible bar per group; layout "icon" or "card"
    'collapsible-groups'(target, collection, collectionId) {
      const groups = collection.groups || [{ id: undefined, title: collection.title, layout: 'card' }];
      target.replaceChildren(...groups.map((group) => {
        const items = collection.items.filter((item) => item.group === group.id);
        const isIcon = group.layout === 'icon';
        const cells = items.flatMap((item, index) => (isIcon
          ? iconItem(item, `popup-${collectionId}-${group.id}-${index + 1}`)
          : [cardItem(item)]));
        return el('div', { class: 'collapsible' },
          el('button', { type: 'button', class: 'collapsible-bar', 'aria-expanded': 'false' },
            el('span', { class: 'collapsible-title' }, group.title),
            el('span', { class: 'collapsible-bar-arrow', 'aria-hidden': 'true' })),
          el('div', { class: 'collapsible-content' },
            el('div', { class: isIcon ? 'icon-grid route-icon-grid' : 'icon-grid card-grid' }, ...cells)));
      }));
    },
  };

  async function renderContent() {
    const targets = document.querySelectorAll('[data-collection][data-render]');
    if (!targets.length) return;
    let content;
    try {
      const response = await fetch(CONTENT_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      content = await response.json();
    } catch (error) {
      console.error('Could not load page content:', error);
      targets.forEach((target) => target.classList.add('content-failed'));
      return;
    }
    targets.forEach((target) => {
      const collectionId = target.dataset.collection;
      const collection = content.collections?.[collectionId];
      const render = renderers[target.dataset.render];
      if (!collection || !render) {
        console.warn(`No content for ${collectionId} / ${target.dataset.render}`);
        return;
      }
      // Hidden items (drafts) stay in the file but out of every list
      const visible = { ...collection, items: (collection.items || []).filter((item) => !item.hidden) };
      render(target, visible, collectionId);
      target.removeAttribute('aria-busy');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderContent);
  else renderContent();
})();
