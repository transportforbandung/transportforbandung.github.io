// intermap-display.js
const routeCache = new Map();
const activeLayers = new Map();
let activeRoutes = new Map();

// Configuration defaults
const config = {
  localRouteBasePath: 'route-data/geojson',
  routesDataUrl: 'route-data/routes.json',
  updateReportUrl: 'route-data/update-report.json',
  overpassEndpoint: 'https://overpass-api.de/api/interpreter',
  ...(window.routeConfig || {}) // Merge with user-provided config
};

// Route name lookup
let routeNameLookup = {};

async function loadRouteNameLookup() {
  if (Object.keys(routeNameLookup).length === 0) {
    const response = await fetch(config.routesDataUrl);
    const { categories } = await response.json();

    // Populate routeNameLookup from categories > routes
    for (const category of categories) {
      for (const route of category.routes) {
        routeNameLookup[route.relationId] = route.name;
      }
    }
  }
}

// route-map.js functions
async function fetchLocalRoute(relationId, displayType, routeColor) {
  await loadRouteNameLookup();

  return new Promise((resolve, reject) => {
    const layerGroup = L.layerGroup();
    const basePath = `${config.localRouteBasePath}/${relationId}`;

    Promise.all([
      fetch(`${basePath}/ways.geojson`),
      fetch(`${basePath}/${displayType === "ways_with_points" ? "stops" : "endstops"}.geojson`)
    ]).then(async ([waysResponse, stopsResponse]) => {
      if (!waysResponse.ok || !stopsResponse.ok) throw new Error('Local files not found');

      const [waysData, stopsData] = await Promise.all([
        waysResponse.json(),
        stopsResponse.json()
      ]);

      // Ensure routeNameLookup is loaded or load its Id
      const routeName = routeNameLookup[relationId.toString()]

      // Load ways data
      waysData.features.forEach(feature => {
        if (feature.geometry.type === "LineString") {
          L.polyline(feature.geometry.coordinates.map(coord => [coord[1], coord[0]]), {
            color: routeColor,
            weight: 4
          }).bindPopup(routeName).addTo(layerGroup);
        }
      });

      // Load stops data
      stopsData.features.forEach(feature => {
        if (feature.geometry.type === "Point") {
          const coords = feature.geometry.coordinates;
          L.circleMarker([coords[1], coords[0]], {
            radius: 5,
            color: routeColor,
            fillColor: "#ffffff",
            fillOpacity: 1
          }).bindPopup(feature.properties?.name || "Unnamed Stop")
            .addTo(layerGroup);
        }
      });

      resolve(layerGroup);
    }).catch(reject);
  });
}

// Overpass API functions if local data is not available
function fetchOverpassRoute(relationId, displayType, routeColor) {
  return new Promise((resolve, reject) => {
    const layerGroup = L.layerGroup();
    const stopQuery = displayType === "ways_with_points" ?
      `node(r:"stop"),node(r:"stop_entry_only"),node(r:"stop_exit_only")` :
      `node(r:"stop_entry_only"),node(r:"stop_exit_only")`;

    const query = `[out:json];
            relation(${relationId});
            way(r);>;out geom;
            ${stopQuery};out geom;`;

    fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`)
      .then(response => {
        if (!response.ok) throw new Error(`Overpass HTTP ${response.status}`);
        return response.json();
      })
      .then(data => {
        if (!Array.isArray(data.elements) || data.elements.length === 0) {
          throw new Error('Overpass returned no elements');
        }
        data.elements.forEach(element => {
          if (element.type === "way" && element.geometry) {
            L.polyline(element.geometry.map(p => [p.lat, p.lon]), {
              color: routeColor,
              weight: 4
            }).addTo(layerGroup);
          }
          else if (element.type === "node") {
            L.circleMarker([element.lat, element.lon], {
              radius: 5,
              color: routeColor,
              fillColor: "#ffffff",
              fillOpacity: 1
            }).bindPopup(element.tags?.name || "Unnamed Stop")
              .addTo(layerGroup);
          }
        });
        resolve(layerGroup);
      }).catch(reject);
  });
}

// route-loader.js functions
async function initializeRoutes() {
  const container = document.getElementById('route-container');
  try {
    const response = await fetch(config.routesDataUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { categories } = await response.json();

    const fragment = document.createDocumentFragment();

    categories.forEach((category, index) => {
      // Each category is a <details>, so it opens without any JavaScript (see CSS/tfb.css)
      const categoryHTML = `
        <details class="accordion mb-3" id="accordion-category-${index}">
          <summary class="accordion-button">${category.name}</summary>
          <div class="accordion-body">
            <div class="form-check mb-3" style="margin-bottom: 1.5rem !important;">
              <input class="form-check-input master-checkbox" 
                     type="checkbox" 
                     id="master-${index}"
                     data-category-index="${index}">
              <label class="form-check-label fw-bold" for="master-${index}">
                Pilih semua
              </label>
            </div>
            ${category.routes.map((route, routeIndex) => `
              <div class="form-check mb-2" style="margin-bottom: 1.0rem !important;">
                <input class="form-check-input route-checkbox" 
                       type="checkbox"
                       id="route-${index}-${routeIndex}"
                       data-relation-id="${route.relationId}"
                       data-display-type="${route.type}"
                       data-route-color="${route.color}"
                       data-category-index="${index}">
                <label class="form-check-label" for="route-${index}-${routeIndex}">
                  ${route.name}
                </label>
              </div>
            `).join('')}
          </div>
        </details>
      `;

      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = categoryHTML;
      fragment.appendChild(tempDiv.firstElementChild);
    });

    container.appendChild(fragment);
    addRouteSearch(container);
    setupEventDelegation();
  } catch (error) {
    console.error('Error initializing routes:', error);
    if (container) {
      container.innerHTML = '<p class="small text-danger mb-0">Daftar rute gagal dimuat. Muat ulang halaman ini atau coba lagi nanti.</p>';
    }
  }
}

// Search box above the route list. Filters routes by name (or category name);
// categories with a match open while searching and return to how they were
// when the search is cleared.
function addRouteSearch(container) {
  const wrap = document.createElement('div');
  wrap.className = 'route-search';
  wrap.innerHTML = `
    <label for="route-search-input" class="visually-hidden">Cari rute</label>
    <input type="search" id="route-search-input" placeholder="Cari rute, mis. Dago" autocomplete="off">
    <p class="route-search-empty" hidden>Tidak ada rute yang cocok.</p>`;
  container.parentElement.insertBefore(wrap, container);

  const input = wrap.querySelector('input');
  const empty = wrap.querySelector('.route-search-empty');
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let openBeforeSearch = null;

  input.addEventListener('input', () => {
    const words = normalize(input.value).split(/\s+/).filter(Boolean);
    const categories = [...container.querySelectorAll('details.accordion')];

    if (words.length === 0) {
      categories.forEach((category, i) => {
        category.hidden = false;
        category.querySelectorAll('.form-check').forEach(row => { row.hidden = false; });
        if (openBeforeSearch) category.open = openBeforeSearch[i];
      });
      openBeforeSearch = null;
      empty.hidden = true;
      return;
    }

    if (!openBeforeSearch) openBeforeSearch = categories.map(category => category.open);
    let matches = 0;
    categories.forEach(category => {
      const categoryName = normalize(category.querySelector('summary').textContent);
      let inCategory = 0;
      category.querySelectorAll('.route-checkbox').forEach(checkbox => {
        const row = checkbox.closest('.form-check');
        const name = normalize(row.textContent);
        const hit = words.every(word => name.includes(word) || categoryName.includes(word));
        row.hidden = !hit;
        if (hit) inCategory++;
      });
      // "Pilih semua" would also tick routes hidden by the search
      category.querySelector('.master-checkbox').closest('.form-check').hidden = true;
      category.hidden = inCategory === 0;
      category.open = inCategory > 0;
      matches += inCategory;
    });
    empty.hidden = matches > 0;
  });
}

// Show per-route loading/error state next to its checkbox; null clears it.
function setRouteStatus(checkbox, state) {
  const wrapper = checkbox.closest('.form-check');
  if (!wrapper) return;
  wrapper.querySelector('.route-status')?.remove();
  if (state === 'loading') {
    wrapper.insertAdjacentHTML('beforeend',
      '<span class="route-status spinner-border spinner-border-sm text-secondary ms-2" role="status" aria-label="Memuat rute"></span>');
  } else if (state === 'error') {
    wrapper.insertAdjacentHTML('beforeend',
      '<div class="route-status small text-danger" role="alert">Rute gagal dimuat. Coba centang lagi.</div>');
  }
}

function setupEventDelegation() {
  const container = document.getElementById('route-container');

  const updateMasterCheckbox = (categoryIndex) => {
    const checkboxes = container.querySelectorAll(
      `.route-checkbox[data-category-index="${categoryIndex}"]`
    );
    const master = container.querySelector(
      `.master-checkbox[data-category-index="${categoryIndex}"]`
    );
    const checkedCount = [...checkboxes].filter(c => c.checked).length;
    master.checked = checkedCount === checkboxes.length;
  };

  const handleMasterChange = async (masterCheckbox) => {
    const categoryIndex = masterCheckbox.dataset.categoryIndex;
    const checkboxes = container.querySelectorAll(
      `.route-checkbox[data-category-index="${categoryIndex}"]`
    );

    masterCheckbox.disabled = true;
    const isChecked = masterCheckbox.checked;

    // Process checkboxes sequentially
    for (const checkbox of checkboxes) {
      if (checkbox.checked !== isChecked) {
        checkbox.checked = isChecked;
        const { relationId, displayType, routeColor } = checkbox.dataset;

        try {
          checkbox.disabled = true;
          if (isChecked) {
            setRouteStatus(checkbox, 'loading');
            await loadRoute(relationId, displayType, routeColor);
          } else {
            unloadRoute(relationId);
          }
          setRouteStatus(checkbox, null);
        } catch (error) {
          console.error(`Route operation failed for ${relationId}:`, error);
          checkbox.checked = false;
          setRouteStatus(checkbox, 'error');
        } finally {
          checkbox.disabled = false;
        }
      }
    }

    masterCheckbox.disabled = false;
    updateMasterCheckbox(categoryIndex);
  };

  container.addEventListener('change', async (e) => {
    const checkbox = e.target;

    if (checkbox.classList.contains('master-checkbox')) {
      await handleMasterChange(checkbox);
      return;
    }

    if (checkbox.classList.contains('route-checkbox')) {
      const categoryIndex = checkbox.dataset.categoryIndex;
      const { relationId, displayType, routeColor } = checkbox.dataset;

      try {
        checkbox.disabled = true;
        if (checkbox.checked) {
          setRouteStatus(checkbox, 'loading');
          await loadRoute(relationId, displayType, routeColor);
        } else {
          unloadRoute(relationId);
        }
        setRouteStatus(checkbox, null);
      } catch (error) {
        console.error(`Route operation failed for ${relationId}:`, error);
        checkbox.checked = false;
        setRouteStatus(checkbox, 'error');
      } finally {
        checkbox.disabled = false;
        updateMasterCheckbox(categoryIndex);
      }
    }
  });
}

async function loadRoute(relationId, displayType, routeColor) {
  if (activeLayers.has(relationId)) {
    map.addLayer(activeLayers.get(relationId));
    return;
  }

  try {
    const layerGroup = routeCache.has(relationId)
      ? routeCache.get(relationId)
      : await fetchRouteData(relationId, displayType, routeColor);

    layerGroup.addTo(map);
    activeLayers.set(relationId, layerGroup);
    routeCache.set(relationId, layerGroup);
  } catch (error) {
    throw new Error(`Failed loading route ${relationId}: ${error.message}`);
  }
}

async function fetchRouteData(relationId, displayType, routeColor) {
  try {
    return await fetchLocalRoute(relationId, displayType, routeColor);
  } catch (localError) {
    console.warn(`Local data missing for ${relationId}:`, localError);
    try {
      return await fetchOverpassRoute(relationId, displayType, routeColor);
    } catch (overpassError) {
      throw new Error(`Both local and Overpass sources failed for ${relationId}`);
    }
  }
}

function unloadRoute(relationId) {
  const layer = activeLayers.get(relationId);
  if (layer && map.hasLayer(layer)) {
    map.removeLayer(layer);
  }
  activeLayers.delete(relationId);
}

// Fill every [data-updated-template] element ("{date}" is replaced) from the
// weekly workflow's report. The text written in the HTML stays as a fallback
// if the report can't be read.
async function showDataUpdatedDate() {
  const targets = document.querySelectorAll('[data-updated-template]');
  if (targets.length === 0) return;
  try {
    const response = await fetch(config.updateReportUrl, { cache: 'no-cache' });
    if (!response.ok) return;
    const { finishedAt } = await response.json();
    const date = new Date(finishedAt);
    if (Number.isNaN(date.getTime())) return;
    const formatted = date.toLocaleDateString('id-ID', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta'
    });
    targets.forEach(el => { el.textContent = el.dataset.updatedTemplate.replace('{date}', formatted); });
  } catch (error) {
    console.warn('Could not read update report:', error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof map !== 'undefined') initializeRoutes();
  showDataUpdatedDate();
});
