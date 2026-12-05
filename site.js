'use strict';

const site = document.querySelector('#site');
const {
  categories, shoots, conditions, allWorks, pages, slugs, categorySlugs, path, photo, lineBreaks, selection,
  contactLinks, bio, servicesCopy, serviceDescription, serviceOffers, serviceFooter, photos, desktopMarkup
} = createRenderer(portfolioContent, rootPath, window.editorPreview?.images);

function updatePageMetadata({page,category,shoot}) {
  const pathname = path(page === 'home' ? '' : page, category, shoot?.id);
  if (site.dataset.metadataPage === pathname && !window.editorPreview) return;
  document.head.querySelectorAll('[data-page-seo]').forEach(node=>node.remove());
  document.head.querySelector('[data-seo-anchor]').insertAdjacentHTML(
    'afterend', seoMarkup(pageMetadata(portfolioContent,page,category,shoot?.id))
  );
  site.dataset.metadataPage = pathname;
}

function readRoute() {
  const route = location.pathname.slice(rootPath.length).replace(/(?:^|\/)index\.html$/,'').replace(/\/$/,'');
  const query = location.search;
  const [page, section, shootId, ...rest] = route.split('/');
  if (rest.length || !['about', 'portfolio', 'terms'].includes(page)) return { page: 'home' };
  if (page === 'about') return { page };

  const category = page === 'terms' ? (Object.hasOwn(conditions,section) ? section : '') :
    ([...categorySlugs].find(([,slug])=>section===slug)?.[0] || '');
  const shoot = page === 'portfolio' && shoots.find(item => slugs.get(item.id) === shootId && item.category === category);
  return { page, category, shoot, fromAll: !!shoot && (history.state?.fromAll || new URLSearchParams(query).get('from') === 'all') };
}

let previousRoute;
let previousPage;
let previousCategory;
let transitionId = 0;

function animateMenu(node, opening) {
  const below = node.matches('.shoot-links, .contact-links');
  const folded = {
    opacity: 0,
    transform: below ? 'translateY(-1.4rem)' : 'translateY(1.4rem)',
    clipPath: below ? 'inset(0 0 100%)' : 'inset(100% 0 0)'
  };
  const style = getComputedStyle(node);
  const current = { opacity: style.opacity, transform: style.transform, clipPath: style.clipPath };
  node.getAnimations().forEach(animation => animation.cancel());
  const expanded = { opacity: 1, transform: 'translateY(0)', clipPath: 'inset(0)' };
  return node.animate(opening ? [folded, expanded] : [current, folded], {
    duration: opening ? 320 : 180, easing: opening ? 'ease-out' : 'ease-in', fill: 'forwards'
  }).finished.catch(() => {});
}
let galleryColumns;
const geometry = new ResizeObserver(adjustLayout);
function adjustLayout() {
  const sidebar = site.querySelector('.sidebar');
  const active = sidebar?.querySelector('.primary [aria-current]');
  if (active) sidebar.style.setProperty('--menu-right',
    (sidebar.getBoundingClientRect().right - active.getBoundingClientRect().right) + 'px');
  for (const label of site.querySelectorAll('.cover-name')) {
    label.classList.remove('smaller', 'wrapped');
    if (label.scrollWidth > label.clientWidth) label.classList.add('smaller');
    if (label.scrollWidth > label.clientWidth) label.classList.add('wrapped');
  }
}
function applyColumns(grid, columns) {
  grid.dataset.columns = columns;
  const button = site.querySelector('.view');
  button.title = button.ariaLabel = columns === 1 ? 'Показать в две колонки' : 'Показать в одну колонку';
}
site.addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (event.target.closest('.view')) {
    const grid = site.querySelector('.photos');
    galleryColumns = Number(grid.dataset.columns) === 1 ? 2 : 1;
    applyColumns(grid, galleryColumns);
    return;
  }
  const anchor = event.target.closest('a[href]');
  if (!anchor || anchor.origin !== location.origin || anchor.target || !anchor.pathname.startsWith(rootPath)) return;
  event.preventDefault();
  if (anchor.matches('.back') && history.state?.portfolioStep) { history.back(); return; }
  if (anchor.href !== location.href || (anchor.hasAttribute('data-from-all') && !history.state?.fromAll)) {
    history.pushState({portfolioStep:true,fromAll:anchor.hasAttribute('data-from-all')}, '', anchor.href);
    render();
  }
});
async function render() {
  const state = readRoute();
  const { page, category, shoot } = state;
  const id = ++transitionId;
  updatePageMetadata(state);
  if (mobileViewport.matches) {
    geometry.disconnect();
    renderMobile(state);
    previousPage = undefined;
    previousCategory = undefined;
    previousRoute = location.href;
    return;
  }
  const menus = [];
  if (page !== previousPage) menus.push('.categories');
  if (page !== previousPage || category !== previousCategory) menus.push('.shoot-links');
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const oldList = site.querySelector('.shoot-links');
  const scrollTop = oldList?.scrollTop || 0;
  if (motion && previousRoute !== undefined) {
    const closing = menus.map(selector => site.querySelector(selector)).filter(Boolean);
    const exits = closing.map(node => animateMenu(node, false));
    if (previousPage === 'terms' && page !== 'terms') {
      const photos = Array.from(site.querySelectorAll('.strip > *')).reverse();
      photos.forEach((photo, index) => {
        const style = getComputedStyle(photo);
        const current = { opacity: style.opacity, transform: style.transform };
        photo.getAnimations().forEach(animation => animation.cancel());
        exits.push(photo.animate([
          current, { opacity: 0, transform: 'translateX(calc(-100% - .6875rem))' }
        ], { duration: 180, delay: index * 35, easing: 'ease-in', fill: 'both' }).finished.catch(() => {}));
      });
      const more = site.querySelector('.more a');
      if (more) exits.push(more.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 150, fill: 'forwards'
      }).finished.catch(() => {}));
    }
    if (exits.length) await Promise.all(exits);
    if (id !== transitionId) return;
  }
  const keyboardFocus = document.activeElement?.matches('a:focus-visible');
  if (previousRoute !== undefined || !site.firstElementChild || window.editorPreview || state.fromAll ||
      site.dataset.staticPage !== location.pathname.replace(/index\.html$/,'')) {
    site.innerHTML = desktopMarkup(state);
  }

  geometry.disconnect();
  geometry.observe(site.querySelector('.primary'));
  const grid = site.querySelector('.photos');
  if (grid) {
    applyColumns(grid, galleryColumns ?? (category && !shoot ? 1 : 2));
    geometry.observe(grid);
  }
  adjustLayout();
  document.fonts.ready.then(adjustLayout);
  if (!menus.includes('.shoot-links') && oldList) site.querySelector('.shoot-links').scrollTop = scrollTop;
  if (motion) {
    for (const selector of menus) {
      const node = site.querySelector(selector);
      if (node) animateMenu(node, true);
    }
  }
  if (motion && page === 'about' && previousPage !== page) {
    animateMenu(site.querySelector('.contact-links'), true);
  }
  previousCategory = category;
  previousPage = page;
  if (previousRoute !== undefined && previousRoute !== location.href) {
    window.scrollTo(0, 0);
    const destination = [...site.querySelectorAll('a[aria-current]')]
      .find(anchor => anchor.href === location.href);
    if (keyboardFocus) (destination || site.querySelector('main')).focus({ preventScroll: true });
  }
  previousRoute = location.href;
}

mobileViewport.addEventListener('change', render);
window.addEventListener('popstate', render);
render();
