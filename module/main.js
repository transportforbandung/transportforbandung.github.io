document.addEventListener('DOMContentLoaded', () => {
  // Scroll Indicator Functionality
  const scrollIndicator = document.querySelector('.scroll-indicator .arrow-line');
  if (scrollIndicator) {
    window.addEventListener('scroll', () => {
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const scrollPosition = window.scrollY;
      const progress = (scrollPosition / scrollHeight) * 100;
      scrollIndicator.style.height = `${100 - progress}%`;
    }, { passive: true });
  }

  // Initialize hamburger menu
  initializeHamburger();

  // Initialize footnotes
  initFootnotes();

  // Set up event delegation for the entire document
  document.addEventListener('click', handleDocumentClick);

  // Counting Animation Functionality
  initCounterAnimation();

  // Collapsible Bar Functionality
  initCollapsibleBars();

  // Guide Swipe Preview Functionality
  initGuideSliders();

  // Update footnote positions on scroll/resize
  window.addEventListener('scroll', updateFnPositions, { passive: true });
  window.addEventListener('resize', updateFnPositions);
});

// Event Delegation Handler
function handleDocumentClick(e) {
  // Close an open <details class="dropdown"> menu when clicking outside it
  document.querySelectorAll('details.dropdown[open]').forEach(menu => {
    if (!menu.contains(e.target)) menu.removeAttribute('open');
  });

  // Handle popup links
  if (e.target.closest('.popup-link')) {
    e.preventDefault();
    const link = e.target.closest('.popup-link');
    openPopup(document.getElementById(link.getAttribute('data-popup')), link);
    return;
  }

  // Handle popup close buttons
  if (e.target.closest('.popup-close-button')) {
    closePopup(e.target.closest('.popup'));
    return;
  }

  // Handle popup background clicks
  if (e.target.classList.contains('popup')) {
    closePopup(e.target);
    return;
  }

  // Handle footnote clicks
  if (e.target.closest('fn')) {
    const fnElement = e.target.closest('fn');
    e.stopPropagation();
    const wasActive = fnElement.classList.contains('active');
    
    // Close all footnotes first
    document.querySelectorAll('fn').forEach(f => {
      f.classList.remove('active');
      f.contentDiv.style.display = 'none';
    });
    
    if (!wasActive) {
      const rect = fnElement.getBoundingClientRect();
      fnElement.contentDiv.style.display = 'block';
      fnElement.contentDiv.style.top = `${rect.top - fnElement.contentDiv.offsetHeight - 5}px`;
      fnElement.contentDiv.style.left = `${rect.left}px`;
      fnElement.classList.add('active');
    }
    return;
  }

  // Close all footnotes when clicking outside
  if (!e.target.closest('fn') && !e.target.closest('.fn-content')) {
    document.querySelectorAll('fn').forEach(f => {
      f.classList.remove('active');
      f.contentDiv.style.display = 'none';
    });
  }
}

// Popups: move focus into the popup on open and back to its link on close
let popupOpener = null;

function openPopup(popup, opener) {
  if (!popup) return;
  popupOpener = opener || null;
  popup.style.display = 'block';
  const closeButton = popup.querySelector('.popup-close-button');
  if (closeButton) closeButton.focus();
}

function closePopup(popup) {
  if (!popup) return;
  popup.style.display = 'none';
  if (popupOpener) popupOpener.focus();
  popupOpener = null;
}

// Esc closes an open popup or the "Versi Sebelumnya" menu
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  document.querySelectorAll('.popup').forEach(popup => {
    if (popup.style.display === 'block') closePopup(popup);
  });
  document.querySelectorAll('details.dropdown[open]').forEach(menu => menu.removeAttribute('open'));
});

// Initialize Footnotes
function initFootnotes() {
  document.querySelectorAll('fn').forEach(fnElement => {
    const content = fnElement.textContent;
    fnElement.innerHTML = '';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'fn-content';
    contentDiv.innerHTML = content;
    document.body.appendChild(contentDiv);
    fnElement.contentDiv = contentDiv;
  });
}

// Initialize Counter Animation
function initCounterAnimation() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const counterElement = entry.target;
        if (counterElement.textContent === "0") {
          const targetNumber = parseInt(counterElement.getAttribute('data-target'), 10);
          startCountingAnimation(counterElement, targetNumber);
        }
        observer.unobserve(counterElement);
      }
    });
  }, { threshold: 0.5 });

  document.querySelectorAll('.counter-number').forEach(counter => {
    observer.observe(counter);
  });
}

function startCountingAnimation(counterElement, targetNumber) {
  let currentNumber = 0;
  const duration = 2000;
  const increment = targetNumber / (duration / 16);

  const updateCounter = () => {
    if (currentNumber < targetNumber) {
      currentNumber += increment;
      counterElement.textContent = Math.floor(currentNumber);
      requestAnimationFrame(updateCounter);
    } else {
      counterElement.textContent = targetNumber;
    }
  };

  updateCounter();
}

// Initialize Collapsible Bars
// The open height comes from the content itself (scrollHeight), not the
// fixed max-height in CSS, so a long list of maps is never cut off.
function initCollapsibleBars() {
  document.addEventListener('click', (e) => {
    const bar = e.target.closest('.collapsible-bar');
    if (!bar) return;
    const content = bar.nextElementSibling;
    const arrow = bar.querySelector('.collapsible-bar-arrow');
    const opening = !content.classList.contains('open');

    bar.classList.toggle('active', opening);
    bar.setAttribute('aria-expanded', String(opening));
    if (arrow) arrow.classList.toggle('rotate', opening);

    if (opening) {
      content.classList.add('open');
      content.style.maxHeight = `${content.scrollHeight}px`;
    } else {
      // Start from the real height so the closing animation still runs
      content.style.maxHeight = `${content.scrollHeight}px`;
      void content.offsetHeight;
      content.classList.remove('open');
      content.style.maxHeight = '';
    }
  });

  // Once open, drop the limit so images that load later can still grow it
  document.addEventListener('transitionend', (e) => {
    const content = e.target;
    if (e.propertyName === 'max-height' &&
        content.classList.contains('collapsible-content') &&
        content.classList.contains('open')) {
      content.style.maxHeight = 'none';
    }
  });
}

// Initialize Guide Sliders using Swiper
function initGuideSliders() {
  let guideSwipers = [];

  function setupGuideSwipers() {
    document.querySelectorAll('.guide-preview-container').forEach(container => {
      if (window.innerWidth < 768) {
        if (!container.classList.contains('swiper-initialized')) {
          container.classList.add('swiper');

          const wrapper = document.createElement('div');
          wrapper.classList.add('swiper-wrapper');

          [...container.children].forEach(child => {
            const slide = document.createElement('div');
            slide.classList.add('swiper-slide');
            slide.appendChild(child);
            wrapper.appendChild(slide);
          });

          container.innerHTML = '';
          container.appendChild(wrapper);

          const pagination = document.createElement('div');
          pagination.className = 'swiper-pagination';
          container.appendChild(pagination);

          const swiper = new Swiper(container, {
            loop: true, // Enable looping
            slidesPerView: 1,
            spaceBetween: 16,
            pagination: {
              el: pagination,
              clickable: true,
            },
            slideToClickedSlide: true, // Navigate to clicked slide
            on: {
              slideChangeTransitionEnd: function () {
                if (this.swiping) {
                  this.slideTo(this.realIndex); // Adjust based on swipe distance
                }
              },
            },
          });

          guideSwipers.push(swiper);
          container.classList.add('swiper-initialized');
        }
      } else {
        if (container.classList.contains('swiper-initialized')) {
          const swiperIndex = guideSwipers.findIndex(sw => sw.el === container);
          if (swiperIndex > -1) {
            guideSwipers[swiperIndex].destroy(true, true);
            guideSwipers.splice(swiperIndex, 1);
          }

          const wrapper = container.querySelector('.swiper-wrapper');
          if (wrapper) {
            container.innerHTML = '';
            [...wrapper.children].forEach(slide => {
              container.appendChild(slide.firstChild);
            });
          }
          container.classList.remove('swiper');
          container.classList.remove('swiper-initialized');
        }
      }
    });
  }

  window.addEventListener('load', setupGuideSwipers);
  window.addEventListener('resize', setupGuideSwipers);
}

function initSlider(container, indicators) {
  let items = container.querySelectorAll('.guide-preview-item');
  let isDragging = false;
  let startPos = 0;
  let prevTranslate = 0;
  let currentIndex = 0;

  function initIndicators() {
    indicators.innerHTML = '';
    items.forEach((_, index) => {
      const dot = document.createElement('span');
      if (index === 0) dot.classList.add('active');
      dot.addEventListener('click', () => goToIndex(index));
      indicators.appendChild(dot);
    });
  }

  function updateIndicators(index) {
    indicators.querySelectorAll('span').forEach((dot, i) => {
      dot.classList.toggle('active', i === index);
    });
  }

  function goToIndex(index) {
    currentIndex = index;
    const itemWidth = container.offsetWidth;
    container.scrollTo({
      left: itemWidth * index,
      behavior: 'smooth'
    });
    updateIndicators(index);
  }

  // Event handlers
  const touchStart = (e) => {
    startPos = getPositionX(e);
    isDragging = true;
    container.classList.add('grabbing');
  };

  const touchMove = (e) => {
    if (!isDragging) return;
    const currentPosition = getPositionX(e);
    const diff = currentPosition - startPos;
    container.scrollLeft = prevTranslate - diff;
  };

  const touchEnd = () => {
    isDragging = false;
    const movedBy = prevTranslate - container.scrollLeft;
    container.classList.remove('grabbing');

    if (Math.abs(movedBy) >= 50) {
      currentIndex = movedBy > 0 ? currentIndex + 1 : currentIndex - 1;
      currentIndex = Math.max(0, Math.min(currentIndex, items.length - 1));
      goToIndex(currentIndex);
    }
  };

  const getPositionX = (event) => {
    return event.type.includes('mouse') ? event.pageX : event.touches[0].clientX;
  };

  // Add event listeners
  container.addEventListener('touchstart', touchStart, { passive: true });
  container.addEventListener('touchmove', touchMove, { passive: false });
  container.addEventListener('touchend', touchEnd);
  container.addEventListener('mousedown', touchStart);
  container.addEventListener('mousemove', touchMove);
  container.addEventListener('mouseup', touchEnd);
  container.addEventListener('mouseleave', touchEnd);

  container.addEventListener('scroll', () => {
    prevTranslate = container.scrollLeft;
    const itemWidth = container.offsetWidth;
    currentIndex = Math.round(container.scrollLeft / itemWidth);
    updateIndicators(currentIndex);
  }, { passive: true });

  initIndicators();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      items = container.querySelectorAll('.guide-preview-item');
      initIndicators();
      goToIndex(currentIndex);
    }, 250);
  });
}

// Position update function for footnotes
function updateFnPositions() {
  document.querySelectorAll('fn.active').forEach(fnElement => {
    const rect = fnElement.getBoundingClientRect();
    const contentDiv = fnElement.contentDiv;
    contentDiv.style.top = `${rect.top - contentDiv.offsetHeight - 5}px`;
    contentDiv.style.left = `${rect.left}px`;
  });
}

// Data Request Form
function openDownloadForm(fileName) {
  document.getElementById('fileRequested').value = fileName;
  document.getElementById('downloadModal').classList.add('is-open');
}

function closeDownloadForm() {
  document.getElementById('downloadModal').classList.remove('is-open');
  document.getElementById('formStatus').textContent = '';
}

// Only pages with the data download form (peta.html) have #downloadForm
document.getElementById('downloadForm')?.addEventListener('submit', async function (e) {
  e.preventDefault();
  const status = document.getElementById('formStatus');
  const submitButton = e.target.querySelector('.download-form-submit');
  submitButton.disabled = true; // Prevents double submissions
  status.textContent = 'Memproses...';

  const payload = {
    name: document.getElementById('name').value,
    email: document.getElementById('email').value,
    institution: document.getElementById('institution').value,
    purpose: document.getElementById('purpose').value,
    fileRequested: document.getElementById('fileRequested').value
  };

  try {
    const response = await fetch('https://script.google.com/macros/s/AKfycbytr3bn9kWCOg9DE-_xfMxVOi2cS8m0iKNGcNDAAGiFQHFQtyBMBR1NoYAMpcrZhmI6/exec', {
      method: 'POST',
      // text/plain avoids a CORS preflight, which Apps Script does not support
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (result.status !== 'success') throw new Error(result.message);

    const link = document.createElement('a');
    link.href = '/route-data/' + payload.fileRequested;
    link.download = payload.fileRequested;
    document.body.appendChild(link);
    link.click();
    link.remove();

    status.textContent = 'Terima kasih, unduhan akan dimulai.';
    e.target.reset();
    setTimeout(closeDownloadForm, 2000);
  } catch (err) {
    status.textContent = 'Gagal mengirim formulir. Coba lagi.';
    console.error(err);
  } finally {
    submitButton.disabled = false;
  }
});

// Hamburger Menu Function
function initializeHamburger() {
  const hamburger = document.querySelector('.hamburger');
  const navLinks = document.querySelector('.nav-links');
  const body = document.body;

  if (hamburger && navLinks) {
    const newHamburger = hamburger.cloneNode(true);
    hamburger.parentNode.replaceChild(newHamburger, hamburger);

    newHamburger.addEventListener('click', () => {
      newHamburger.classList.toggle('active');
      navLinks.classList.toggle('active');
      body.classList.toggle('menu-open');
    });

    document.addEventListener('click', (event) => {
      if (!event.target.closest('.navbar') && navLinks.classList.contains('active')) {
        newHamburger.classList.remove('active');
        navLinks.classList.remove('active');
        body.classList.remove('menu-open');
      }
    });

    // Use event delegation for nav links
    navLinks.addEventListener('click', (e) => {
      if (e.target.tagName === 'A') {
        newHamburger.classList.remove('active');
        navLinks.classList.remove('active');
        body.classList.remove('menu-open');
      }
    });
  }
}

// Global exports
window.initializeHamburger = initializeHamburger;
