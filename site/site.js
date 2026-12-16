const $ = selector => document.querySelector(selector);

// Keep the brand, links and download in the same nav as its edges draw inward.
const dock = $('#dock');
const island = dock.querySelector('nav');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let dockFrame;
let wide;
let narrow;
function measureIsland() {
  wide = Math.min(1120, document.documentElement.clientWidth - 16);
  const style = getComputedStyle(island);
  const content = Array.from(island.children).reduce((width, child) => width + child.getBoundingClientRect().width, 0);
  const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  narrow = Math.min(wide, Math.ceil(content + 2 * parseFloat(style.columnGap) + padding));
  scheduleDock();
}
function sizeIsland() {
  dockFrame = 0;
  const distance = Math.max(0, Math.min(1, scrollY / 170));
  const progress = motion.matches ? Number(distance > .5) : 1 - (1 - distance) ** 3;
  island.style.setProperty('--bar-width', (wide + (narrow - wide) * progress) + 'px');
  island.style.setProperty('--bar-height', (68 - 12 * progress) + 'px');
  island.style.setProperty('--curve', (22 * progress) + 'px');
  dock.classList.toggle('compact', progress > .45);
}
function scheduleDock() {
  if (!dockFrame) dockFrame = requestAnimationFrame(sizeIsland);
}
addEventListener('scroll', scheduleDock, { passive: true });
addEventListener('resize', measureIsland);
document.fonts.ready.then(measureIsland);
measureIsland();

const drift = $('.drift');
let driftFrame = 0;
let pointerX, pointerY;

function moveDrift() {
  driftFrame = 0;
  drift.style.setProperty('--drift-x', pointerX + 'px');
  drift.style.setProperty('--drift-y', pointerY + 'px');
}

function resetDrift() {
  cancelAnimationFrame(driftFrame);
  driftFrame = 0;
  drift.style.removeProperty('--drift-x');
  drift.style.removeProperty('--drift-y');
}

window.addEventListener('pointermove', event => {
  if (motion.matches || event.pointerType === 'touch') return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (!driftFrame) driftFrame = requestAnimationFrame(moveDrift);
}, { passive: true });
document.documentElement.addEventListener('pointerleave', resetDrift);
window.addEventListener('blur', resetDrift);
motion.addEventListener('change', resetDrift);

// A short DOM animation of the extension's hold, choose, release gesture.
const film = $('#film');
const filmToggle = $('#film-toggle');
const frames = [
  ['page', 'map', 1300], ['choose', 'book', 850], ['choose', 'wiki', 800], ['page', 'wiki', 1650],
  ['choose', 'map', 1050], ['page', 'map', 1050]
];
const filmDomains = { wiki: 'wikipedia.org', book: 'gutenberg.org', map: 'openstreetmap.org' };
let shot = 0;
let filmTimer;
let filmVisible = false;
let filmPaused = motion.matches;
function paintFilm() {
  const [phase, site] = frames[shot];
  film.dataset.phase = phase;
  for (const card of film.querySelectorAll('[data-card]')) card.classList.toggle('chosen', card.dataset.card === site);
  $('#film-address').textContent = phase === 'choose' ? 'Your tabs' : filmDomains[site];
  if (phase === 'choose' && !filmPaused && filmVisible && !motion.matches) {
    film.querySelector('.keys kbd:last-child').animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(3px)', background: '#e8eddf', offset: .35 },
      { transform: 'translateY(0)' }
    ], { duration: 310 });
  }
  filmToggle.setAttribute('aria-label', filmPaused ? 'Play opening animation' : 'Pause opening animation');
  filmToggle.firstElementChild.textContent = filmPaused ? '▶' : 'Ⅱ';
}
function scheduleFilm() {
  clearTimeout(filmTimer);
  paintFilm();
  if (filmPaused || !filmVisible || document.hidden) return;
  filmTimer = setTimeout(() => { shot = (shot + 1) % frames.length; scheduleFilm(); }, frames[shot][2]);
}
filmToggle.onclick = () => { filmPaused = !filmPaused; scheduleFilm(); };
new IntersectionObserver(([entry]) => { filmVisible = entry.isIntersecting; scheduleFilm(); }).observe(film);
document.addEventListener('visibilitychange', scheduleFilm);
motion.addEventListener('change', () => { filmPaused = motion.matches; scheduleFilm(); sizeIsland(); });
paintFilm();

const storybook = 'https://5ccbc373887ca40020446347-wtuhidckxo.chromatic.com/';
const websites = [
  { id:'notion', name:'Notion', title:'Creator Hub', badge:'N', color:'#343434', url:'https://assorted-cord-f91.notion.site/41a135475c3081f79525d681da2ec630', embed:'https://assorted-cord-f91.notion.site/ebd/41a135475c3081f79525d681da2ec630', width:650 },
  { id:'figma', name:'Figma', title:'Landing page artboards', badge:'F', color:'#9f53e8', url:'https://www.figma.com/design/nrPSsILSYjesyc5UHjYYa4', embed:'site-assets/design-canvas.html', width:810 },
  { id:'story', name:'Storybook', title:'Button variants', badge:'S', color:'#ec4a89', url:storybook+'?path=/story/button--all', embed:storybook+'?path=/story/button--all&panel=false', width:870 },
  { id:'mdn', name:'MDN', title:'CSS Grid', badge:'M', color:'#344b75', url:'https://developer.mozilla.org/en-US/docs/Web/CSS/grid-template-columns', embed:'https://interactive-examples.mdn.mozilla.net/pages/css/grid-template-columns.html', width:700 },
  { id:'pen', name:'CodePen', title:'Button motion', badge:'◇', color:'#282a32', url:'https://codepen.io/aaroniker/pen/OJPqPMR', embed:'site-assets/button-motion.html', width:700 },
  { id:'fonts', name:'Google Fonts', title:'Bricolage Grotesque', badge:'G', color:'#3265bb', url:'https://fonts.google.com/specimen/Bricolage+Grotesque', embed:'site-assets/specimen.html', width:470 }
];
const pages = new Map(websites.map(site => [site.id, site]));
let tabs = websites.map(site => site.id);
let recent = ['story','figma','notion','mdn','pen','fonts'];
let active = 'story';
let selected = 'figma';
let open = false;
let held = false;
let ready = false;
const previewToggle = $('#preview-toggle');
const views = new Map();
const panel = $('.frame-panel');
let search;

function favicon(site) {
  const badge = document.createElement('span');
  badge.className = 'favicon';
  badge.style.backgroundColor = site.color;
  badge.textContent = site.badge;
  badge.ariaHidden = 'true';
  return badge;
}
function button(label, className, action) {
  const control = document.createElement('button');
  control.type = 'button';
  control.className = className;
  control.ariaLabel = label;
  control.onclick = action;
  return control;
}
function sizeFrame(view) {
  if (!view?.frame || view.page.hidden) return;
  const { clientWidth: width, clientHeight: height } = view.page;
  if (!width || !height) return;
  const viewportWidth = Math.max(width, Math.min(pages.get(view.page.dataset.id).width, width / .74));
  const scale = width / viewportWidth;
  view.frame.style.width = viewportWidth + 'px';
  view.frame.style.height = Math.ceil(height / scale) + 'px';
  view.frame.style.transform = 'scale(' + scale + ')';
}
const resizeSites = new ResizeObserver(entries => {
  for (const entry of entries) {
    const view = views.get(entry.target.dataset.id);
    if (entry.target === view?.viewport) sizeThumbnail(view);
    else sizeFrame(view);
  }
});
function sizeThumbnail(view) {
  if (!view?.thumbnail || !view.viewport.clientWidth) return;
  const site = pages.get(view.viewport.dataset.id);
  const width = Math.min(site.width, 560);
  const scale = view.viewport.clientWidth / width;
  view.thumbnail.style.width = width + 'px';
  view.thumbnail.style.height = Math.ceil(view.viewport.clientHeight / scale) + 'px';
  view.thumbnail.style.transform = 'scale(' + scale + ')';
}
function loadThumbnail(site, view) {
  if (view.thumbnail) return;
  const frame = document.createElement('iframe');
  frame.title = site.name + ' thumbnail';
  frame.tabIndex = -1;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.src = site.id === 'story' ? storybook + 'iframe.html?id=button--all&viewMode=story' : site.embed;
  frame.onload = () => { frame.classList.add('loaded'); };
  view.thumbnail = frame;
  view.viewport.append(frame);
  sizeThumbnail(view);
}
function loadFrame(site, view) {
  if (view.frame || !ready) return;
  const frame = document.createElement('iframe');
  frame.title = site.name + ' live website';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-presentation');
  frame.src = site.embed || site.url;
  frame.onload = () => { view.note.hidden = true; };
  view.frame = frame;
  view.page.prepend(frame);
}
function makeView(site) {
  const root = document.createElement('div');
  root.className = 'site ts-card';
  const heading = document.createElement('div');
  heading.className = 'ts-card-head';
  const name = document.createElement('span');
  name.className = 'ts-name';
  name.textContent = site.name;
  const current = document.createElement('span');
  current.className = 'ts-current';
  current.textContent = 'Current';
  heading.append(favicon(site), name, current);
  const viewport = document.createElement('div');
  viewport.className = 'viewport ts-preview';
  viewport.dataset.id = site.id;
  viewport.classList.add('thumb-' + site.id);
  viewport.append($('#workspace-art').content.querySelector('[data-art="' + site.id + '"]').cloneNode(true));
  const page = document.createElement('div');
  page.className = 'workspace-page';
  page.dataset.id = site.id;
  $('#workspace-pages').append(page);
  const note = document.createElement('span');
  note.className = 'load-note';
  note.textContent = 'Loading ' + site.name + '…';
  page.append(note);
  const pick = button('Switch to ' + site.name, 'pick', () => activate(site.id));
  pick.onfocus = () => highlight(site.id);
  pick.onpointermove = event => { if (event.pointerType === 'mouse') highlight(site.id); };
  const remove = button('Close ' + site.name, 'ts-close', () => closeTab(site.id));
  remove.textContent = '×';
  root.append(heading, viewport, pick, remove);
  const view = { root, heading, current, viewport, page, note, pick, remove };
  views.set(site.id, view);
  $('#sites').append(root);
  resizeSites.observe(page);
  resizeSites.observe(viewport);
  return view;
}
function syncSites() {
  $('#desk').classList.toggle('preview', open);
  panel.hidden = !open;
  $('#workspace-pages').inert = open;
  $('#count').textContent = tabs.length;
  for (const id of tabs) {
    const site = pages.get(id);
    const view = views.get(id) || makeView(site);
    view.page.hidden = id !== active;
    view.root.hidden = false;
    view.root.style.order = recent.indexOf(id);
    view.root.classList.toggle('ts-selected', open && selected === id);
    view.current.hidden = id !== active;
    view.heading.hidden = view.pick.hidden = view.remove.hidden = !open;
    view.remove.disabled = tabs.length === 1;
    view.viewport.inert = open;
    if (!view.page.hidden) loadFrame(site, view);
    if (open) loadThumbnail(site, view);
    sizeFrame(view);
  }
  search?.update(tabs.map(id => ({ title: pages.get(id).name + ' ' + pages.get(id).title, url: pages.get(id).url })));
}
function highlight(id, focus = false) {
  selected = id;
  for (const [key, view] of views) view.root.classList.toggle('ts-selected', key === id && open);
  if (focus) {
    const pick = views.get(id)?.pick;
    pick?.focus({ preventScroll: true });
    if (pick) {
      const grid = $('#sites');
      const card = pick.getBoundingClientRect();
      const bounds = grid.getBoundingClientRect();
      if (card.top < bounds.top) grid.scrollTop += card.top - bounds.top;
      else if (card.bottom > bounds.bottom) grid.scrollTop += card.bottom - bounds.bottom;
    }
  }
}
function drawTabs() {
  const labels = tabs.map(id => {
    const site = pages.get(id);
    const tab = button(site.name, id === active ? 'tab active' : 'tab', () => {
      activate(id);
      $('#tabs [aria-pressed="true"]').focus({ preventScroll: true });
    });
    tab.setAttribute('aria-pressed', String(id === active));
    const title = document.createElement('span');
    title.textContent = site.name;
    tab.append(favicon(site), title);
    return tab;
  });
  $('#tabs').replaceChildren(...labels);
  $('#add').hidden = tabs.length === websites.length;
}
function controls() {
  previewToggle.setAttribute('aria-expanded', String(open));
  $('#toolbar-switcher').setAttribute('aria-expanded', String(open));
  const site = pages.get(active);
  $('#address').textContent = site.id === 'story' ? 'Storybook / Button / All variants' : new URL(site.url).host.replace(/^www\./, '');
}
function closeOverlay() {
  open = held = false;
  search = undefined;
  panel.removeAttribute('id');
  for (const node of panel.querySelectorAll('.ts-tools, .ts-search-box, .ts-search-empty, .ts-quick, .ts-hints')) node.remove();
  for (const {root} of views.values()) {
    root.removeAttribute('role');
    root.removeAttribute('tabindex');
  }
}
function activate(id) {
  active = id;
  recent = [id, ...recent.filter(key => key !== id)];
  closeOverlay();
  syncSites();
  drawTabs();
  controls();
  previewToggle.focus({ preventScroll: true });
}
function showPreviews(keyboard = false) {
  ready = true;
  if (!open) {
    panel.id = 'ts-window';
    search = tabTabAppearance.addSwitcherControls(panel, panel.querySelector('.ts-header'), dismiss);
  }
  if (keyboard && held) {
    selected = recent[(recent.indexOf(selected) + 1) % recent.length];
  } else {
    selected = recent[1] || recent[0];
  }
  open = true;
  held = keyboard;
  syncSites();
  controls();
  highlight(selected, true);
}
function dismiss() {
  closeOverlay();
  syncSites();
  controls();
  previewToggle.focus({ preventScroll: true });
}
function closeTab(id) {
  if (tabs.length <= 1) return;
  const view = views.get(id);
  resizeSites.unobserve(view.page);
  resizeSites.unobserve(view.viewport);
  view.page.remove();
  view.root.remove();
  views.delete(id);
  tabs = tabs.filter(key => key !== id);
  recent = recent.filter(key => key !== id);
  if (active === id) active = recent[0];
  if (selected === id) selected = recent[0];
  syncSites();
  drawTabs();
  controls();
  highlight(selected, true);
}
$('#add').onclick = () => {
  const next = websites.find(site => !tabs.includes(site.id));
  if (!next) return;
  tabs.push(next.id);
  recent.push(next.id);
  syncSites();
  drawTabs();
  if (open) highlight(next.id, true);
  else activate(next.id);
};
function togglePreviews() {
  if (open) dismiss();
  else showPreviews();
}
previewToggle.onclick = togglePreviews;
$('#toolbar-switcher').onclick = togglePreviews;
$('#desk').onclick = event => { if (event.target === $('#desk') && open) dismiss(); };
let demoVisible = false;
const demo = $('#demo');
new IntersectionObserver(([entry]) => {
  demoVisible = entry.isIntersecting;
}, { threshold: .18 }).observe(demo);
document.addEventListener('keydown', event => {
  if ((!demoVisible && event.target !== previewToggle) || $('#install').open) return;
  if (open && demo.contains(event.target) && search.handleKeydown(event)) return;
  if (event.key === 'Escape' && open && demo.contains(event.target)) {
    event.preventDefault();
    dismiss();
    return;
  }
  if (event.target.closest('input,textarea,[contenteditable=true]')) return;
  if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'q') {
    event.preventDefault();
    showPreviews(true);
    return;
  }
  if (!open || !demo.contains(event.target)) return;
  const visible = recent.filter(id => !views.get(id).root.hidden);
  if (!visible.length) return;
  const cols = getComputedStyle($('#sites')).gridTemplateColumns.split(' ').length;
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[event.key];
  if (step) {
    event.preventDefault();
    highlight(visible[(visible.indexOf(selected) + step + visible.length * cols) % visible.length], true);
  } else if (event.key === 'Enter' && event.target.matches('.site,.pick')) {
    event.preventDefault();
    const target = event.target.closest('.site').querySelector('.viewport');
    activate(target.dataset.id);
  }
});
addEventListener('keyup', event => {
  if (held && event.key === 'Control') {
    held = false;
    if (!search?.active) activate(selected);
  }
});
addEventListener('blur', () => { held = false; });
const install = $('#install');
for (const link of document.querySelectorAll('[data-download],[data-guide]')) link.addEventListener('click', event => {
  if (!event.metaKey && !event.ctrlKey && !install.open) install.showModal();
});
$('#close-guide').onclick = () => install.close();
install.onclick = event => { if (event.target === install) install.close(); };
const loadOnApproach = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  ready = true;
  syncSites();
  loadOnApproach.disconnect();
}, { rootMargin: '180px' });
drawTabs();
syncSites();
controls();
loadOnApproach.observe($('#desk'));
