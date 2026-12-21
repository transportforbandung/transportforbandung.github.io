// fetch-script.js
function loadComponent(url, elementId, callback) {
  console.log(`Loading ${url} into #${elementId}...`);
  fetch(url)
    .then(response => {
      if (!response.ok) throw new Error(`Failed to load ${url}: ${response.statusText}`);
      return response.text();
    })
    .then(data => {
      console.log(`Successfully loaded ${url}`);
      const container = document.getElementById(elementId);
      container.innerHTML = data;
      
      // Dispatch a custom event after insertion
      const event = new CustomEvent('component-loaded', {
        detail: { elementId, content: data }
      });
      container.dispatchEvent(event);
      
      if (callback) callback();
    })
    .catch(console.error);
}

// Load module with enhanced initialization
loadComponent('/module/header.html', 'header', () => {
  // Re-initialize hamburger after header load
  initializeHamburger();
  
  // Add mutation observer for dynamic content changes
  const headerObserver = new MutationObserver((mutations) => {
    initializeHamburger();
  });
  
  const header = document.getElementById('header');
  headerObserver.observe(header, {
    childList: true,
    subtree: true
  });
});

// Copyright year: the year of the last route data update (route-data/update-report.json,
// written by the weekly workflow), in Jakarta time. The year in footer.html stays if the
// report can't be read or has no valid date.
async function showCopyrightYear() {
  const el = document.getElementById('copyright-year');
  if (!el) return;
  try {
    const response = await fetch('/route-data/update-report.json', { cache: 'no-cache' });
    if (!response.ok) return;
    const { finishedAt } = await response.json();
    const date = new Date(finishedAt);
    if (Number.isNaN(date.getTime())) return;
    const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(date);
    if (/^\d{4}$/.test(year)) el.textContent = year;
  } catch (error) {
    console.warn('Could not read update report for the copyright year:', error);
  }
}

loadComponent('/module/footer.html', 'footer', showCopyrightYear);
