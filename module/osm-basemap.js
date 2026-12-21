// osm-basemap.js
let map;
let routeLayer;
let isGPSActive = false;
let watchId = null;
let userMarker = null;
let gpsButton;

function initMap() {
    const key = 'cajvPScYRyeaWL7RvReS'; // MapTiler API key

    // Create map centered on Bandung
    map = L.map('map').setView([-6.9104, 107.6183], 12);

    // Use custom MapTiler vector map
    const mtLayer = L.maptiler.maptilerLayer({
        apiKey: key,
        style: 'https://api.maptiler.com/maps/7cd7cac8-4971-44d1-952b-c04bc40da410/style.json',
    }).addTo(map);

    // When vector tiles load, hide the loader
    map.on('load', () => {
        const loader = document.getElementById('loader');
        if (loader) loader.style.display = 'none';
    });

    // Apply visual filters to the base map (grayscale, brightness, saturation)
    mtLayer.getContainer().style.filter = 'grayscale(10%) brightness(90%) saturate(90%)';

    // Create empty layer group for routes
    routeLayer = L.layerGroup().addTo(map);

    // Add full-screen control
    const fullscreenControl = L.control.fullscreen({
        position: 'topleft',
        title: false,
        forceSeparateButton: true,
        fullscreenElement: false
    }).addTo(map);

    // Customize fullscreen button icons
    setTimeout(() => {
        const fullscreenButton = document.querySelector('a.leaflet-control-zoom-fullscreen.fullscreen-icon');
        if (fullscreenButton) {
            fullscreenButton.innerHTML = '<i class="bi bi-fullscreen"></i>';
            fullscreenButton.title = "Layar Penuh";

            map.on('enterFullscreen', () => {
                fullscreenButton.innerHTML = '<i class="bi bi-fullscreen-exit"></i>';
                fullscreenButton.title = "Keluar Layar Penuh";
            });

            map.on('exitFullscreen', () => {
                fullscreenButton.innerHTML = '<i class="bi bi-fullscreen"></i>';
                fullscreenButton.title = "Layar Penuh";
            });
        }
    }, 100);

    addRouteContainerControl();
    createGPSButton();
}

document.addEventListener('DOMContentLoaded', initMap);

// GPS tracking functions
function initGPSTracking() {
    if (isGPSActive) return;

    if (!navigator.geolocation) {
        alert("Geolocation is not supported by your browser.");
        return;
    }

    const userIcon = L.icon({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
    });

    userMarker = L.marker([0, 0], { icon: userIcon }).addTo(map);
    let hasCentered = false;

    watchId = navigator.geolocation.watchPosition(
        (position) => {
            const { latitude, longitude } = position.coords;
            userMarker.setLatLng([latitude, longitude]);
            if (!hasCentered) {
                map.setView([latitude, longitude], 15);
                hasCentered = true;
            }
        },
        (error) => {
            console.error("Error getting location:", error.message);
            stopGPSTracking();
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
    );

    isGPSActive = true;
    gpsButton.getContainer().classList.add('active');
}

function stopGPSTracking() {
    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }
    if (userMarker) {
        map.removeLayer(userMarker);
        userMarker = null;
    }
    isGPSActive = false;
    gpsButton.getContainer().classList.remove('active');
}

function createGPSButton() {
    const GPSButton = L.Control.extend({
        onAdd: function(map) {
            const button = L.DomUtil.create('button', 'leaflet-bar leaflet-control leaflet-control-gps');
            button.innerHTML = '<i class="bi bi-cursor-fill"></i>';
            button.title = 'Aktifkan Pelacakan GPS';
            button.style.cssText = 'width: 34px; height: 34px; background-color: white; border: 2px solid rgba(0,0,0,0.2); cursor: pointer; color: #000; align-items: center; justify-content: center;';

            L.DomEvent.on(button, 'click', function(e) {
                L.DomEvent.stopPropagation(e);
                isGPSActive ? stopGPSTracking() : initGPSTracking();
            });

            return button;
        }
    });

    gpsButton = new GPSButton({ position: 'topleft' }).addTo(map);
}

// Route list panel. It sits directly in the map container (not inside a Leaflet
// control) so that on phones it can dock to the bottom edge as a sheet; layout is
// in style.css (.route-panel). This function only moves the markup in and toggles it.
// Opens by default on desktop when the page sets routeConfig.openRoutesOnDesktop.
function addRouteContainerControl() {
    const sourceElement = document.getElementById('sidebar-map');
    if (!sourceElement) {
        console.error('Route container template not found!');
        return;
    }

    const panel = L.DomUtil.create('div', 'route-panel sidebar-content border bg-white shadow', map.getContainer());
    panel.id = 'route-panel';
    // Move the sidebar into the map rather than copying it, so its ids
    // (route-container, data-updated) exist once and listeners survive.
    while (sourceElement.firstChild) panel.appendChild(sourceElement.firstChild);
    sourceElement.remove();
    // Clicks, drags and scrolling inside the panel must not move the map
    L.DomEvent.disableClickPropagation(panel);
    L.DomEvent.disableScrollPropagation(panel);

    // On phones the panel is a bottom sheet. Opening it makes the map
    // taller, so the sheet covers only SHEET_OVERLAP px of the map as it was.
    const SHEET_OVERLAP = 96;
    const phone = window.matchMedia('(max-width: 768px)');
    const mapEl = map.getContainer();
    let fullscreen = false;
    const fitMapToSheet = (open, scroll) => {
        const extend = open && phone.matches && !fullscreen;
        mapEl.style.height = '';
        // The site header is fixed, so it hides the top of the viewport
        const header = document.querySelector('header.navbar');
        const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
        if (extend) {
            const baseHeight = mapEl.offsetHeight;
            const wanted = baseHeight + Math.max(0, panel.offsetHeight - SHEET_OVERLAP);
            // Keep the whole map, toggle and sheet on screen at once
            const fits = window.innerHeight - headerBottom - 16;
            mapEl.style.height = `${Math.max(baseHeight, Math.min(wanted, fits))}px`;
        }
        map.invalidateSize({ pan: false });
        if (extend && scroll) {
            // Scroll the page (not the map) so the map sits just below the header
            const rect = mapEl.getBoundingClientRect();
            let by = 0;
            if (rect.bottom > window.innerHeight - 8) by = rect.bottom - (window.innerHeight - 8);
            if (rect.top - by < headerBottom + 8) by = rect.top - (headerBottom + 8);
            if (by !== 0) window.scrollBy({ top: by, behavior: 'smooth' });
        }
    };

    let button;
    const setOpen = (open, scroll = false) => {
        panel.classList.toggle('is-open', open);
        fitMapToSheet(open, scroll);
        const label = open ? 'Tutup daftar rute' : 'Buka daftar rute';
        button.innerHTML = open ? '<i class="bi bi-x-lg"></i>' : '<i class="bi bi-list"></i>';
        button.setAttribute('aria-expanded', String(open));
        button.setAttribute('aria-label', label);
        button.title = label;
    };

    const RouteToggle = L.Control.extend({
        options: { position: 'topright' },
        onAdd: function () {
            button = L.DomUtil.create('button', 'btn btn-primary shadow route-panel-toggle');
            button.type = 'button';
            button.setAttribute('aria-controls', 'route-panel');
            L.DomEvent.disableClickPropagation(button);
            L.DomEvent.on(button, 'click', () => setOpen(!panel.classList.contains('is-open'), true));
            return button;
        }
    });
    map.addControl(new RouteToggle());

    const config = window.routeConfig || {};
    setOpen(Boolean(config.openRoutesOnDesktop) && !phone.matches);

    const refit = () => fitMapToSheet(panel.classList.contains('is-open'), false);
    phone.addEventListener('change', refit);
    // Follow the sheet when a category opens or the search narrows the list
    let lastSheetHeight = 0;
    new ResizeObserver(() => {
        if (panel.offsetHeight === lastSheetHeight) return;
        lastSheetHeight = panel.offsetHeight;
        if (phone.matches && panel.classList.contains('is-open')) refit();
    }).observe(panel);
    map.on('enterFullscreen', () => { fullscreen = true; refit(); });
    map.on('exitFullscreen', () => { fullscreen = false; refit(); });
}
