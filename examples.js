const reel = one('#case-reel');
const panels = [...reel.querySelectorAll('.case-panel')];
const rotation = one('#cases-rotation');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let firstSlot = 0;
let stride = 0;
let enabled = !reducedMotion.matches;
let inView = false;
let held = false;
let touching = false;
let keyboardFocus = false;
let resumeAt = 0;
let frame = 0;
let wakeTimer = 0;
let previousTime = 0;
let remainder = 0;
let activePanel;

function setActivePanel(panel) {
  if (activePanel === panel) return;
  if (activePanel) {
    delete activePanel.dataset.active;
    activePanel.querySelector('video').controls = false;
    activePanel.querySelector('.case-play').hidden = false;
  }
  activePanel = panel;
  if (panel) {
    panel.dataset.active = '';
    panel.querySelector('video').controls = true;
    panel.querySelector('.case-play').hidden = true;
  }
}

for (const panel of panels) {
  const video = panel.querySelector('video');
  const play = panel.querySelector('.case-play');
  const transition = panel.querySelector('[data-transition]');
  video.controls = false;
  play.hidden = false;
  transition.hidden = false;
  play.addEventListener('click', () => {
    setActivePanel(panel);
    video.focus({ preventScroll: true });
    video.play().catch(() => { if (video.paused && activePanel === panel) setActivePanel(null); });
  });
  transition.addEventListener('click', () => playAt(video, Number(transition.dataset.start || 12.5)));
  video.addEventListener('play', () => setActivePanel(panel));
  video.addEventListener('ended', () => {
    if (activePanel === panel) setActivePanel(null);
  });
}

function wrapIndex(index) {
  return ((index % panels.length) + panels.length) % panels.length;
}

// Shift the visual order while retaining each original video, ID, and keyboard target.
function placeAt(index, fraction = 0) {
  const room = Math.max(0, Math.floor((reel.scrollWidth - reel.clientWidth) / stride));
  const buffer = enabled ? Math.floor(room / 2) : 0;
  firstSlot = enabled ? wrapIndex(index - buffer) : 0;
  panels.forEach((panel, i) => { panel.style.order = wrapIndex(i - firstSlot); });
  reel.scrollLeft = (wrapIndex(index - firstSlot) + fraction) * stride;
}
function linkedPanel() {
  return document.getElementById(location.hash.slice(1))?.closest('.case-panel');
}
function measure() {
  const position = stride ? firstSlot + reel.scrollLeft / stride : Math.max(0, panels.indexOf(linkedPanel()));
  stride = panels[0].getBoundingClientRect().width + parseFloat(getComputedStyle(reel).columnGap);
  const slot = Math.floor(position);
  if (stride > 0) placeAt(wrapIndex(slot), position - slot);
}
measure();
new ResizeObserver(measure).observe(reel);

function advance(now) {
  const elapsed = previousTime ? Math.min(now - previousTime, 64) : 0;
  previousTime = now;
  remainder += elapsed * 0.03; // 30 CSS pixels per second, independent of refresh rate.
  const pixels = Math.floor(remainder);
  remainder -= pixels;
  if (pixels && stride) {
    const left = Math.max(0, reel.scrollLeft) + pixels;
    if (left >= reel.scrollWidth - reel.clientWidth - 1) {
      const position = firstSlot + left / stride;
      const slot = Math.floor(position);
      placeAt(wrapIndex(slot), position - slot);
    } else {
      reel.scrollLeft = left;
    }
  }
  frame = requestAnimationFrame(advance);
}
function syncMotion() {
  cancelAnimationFrame(frame);
  clearTimeout(wakeTimer);
  previousTime = 0;
  if (!enabled || !inView || held || touching || keyboardFocus || document.hidden ||
      players.some(video => !video.paused && !video.ended)) return;
  const wait = resumeAt - performance.now();
  if (wait > 0) wakeTimer = setTimeout(syncMotion, wait);
  else frame = requestAnimationFrame(advance);
}
function restAfterInput() {
  resumeAt = performance.now() + 1000;
  syncMotion();
}
function setRotation(on) {
  enabled = on;
  const label = on ? 'Pause automatic scrolling' : 'Resume automatic scrolling';
  rotation.setAttribute('aria-label', label);
  rotation.title = label;
  rotation.dataset.running = String(on);
  syncMotion();
}
rotation.addEventListener('click', () => setRotation(!enabled));
reducedMotion.addEventListener('change', () => {
  setRotation(!reducedMotion.matches);
  measure();
});
window.addEventListener('hashchange', () => {
  const panel = linkedPanel();
  if (panel) placeAt(panels.indexOf(panel));
  restAfterInput();
});
new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting;
  syncMotion();
}).observe(reel);
document.addEventListener('visibilitychange', syncMotion);
for (const player of players) {
  for (const event of ['play', 'pause', 'ended']) player.addEventListener(event, syncMotion);
}

let drag;
let blockClick = false;
reel.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  held = true;
  keyboardFocus = false;
  blockClick = false;
  if (event.pointerType === 'mouse' && !event.target.closest('video[controls], [data-transition]')) {
    drag = { id: event.pointerId, x: event.clientX, left: reel.scrollLeft };
  }
  syncMotion();
});
reel.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId) return;
  const distance = drag.x - event.clientX;
  if (!blockClick && Math.abs(distance) < 6) return;
  if (!blockClick) reel.setPointerCapture(event.pointerId);
  blockClick = true;
  reel.dataset.dragging = '';
  reel.scrollLeft = drag.left + distance;
  event.preventDefault();
});
function releasePointer() {
  if (!held) return;
  held = false;
  drag = null;
  delete reel.dataset.dragging;
  restAfterInput();
}
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);
reel.addEventListener('click', event => {
  if (!blockClick || event.detail === 0) return;
  blockClick = false;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
reel.addEventListener('touchstart', () => { touching = true; syncMotion(); }, { passive: true });
function releaseTouch(event) {
  touching = event.touches.length > 0;
  restAfterInput();
}
reel.addEventListener('touchend', releaseTouch, { passive: true });
reel.addEventListener('touchcancel', releaseTouch, { passive: true });
reel.addEventListener('wheel', event => {
  if (event.deltaX || event.shiftKey) restAfterInput();
}, { passive: true });
reel.addEventListener('scroll', () => {
  if (touching || held || performance.now() < resumeAt) restAfterInput();
}, { passive: true });
reel.addEventListener('focusin', event => {
  keyboardFocus = !held && event.target.matches(':focus-visible');
  syncMotion();
});
reel.addEventListener('focusout', () => { keyboardFocus = false; syncMotion(); });
reel.addEventListener('keydown', event => {
  if (event.target !== reel) return;
  const current = wrapIndex(firstSlot + Math.round(reel.scrollLeft / stride));
  switch (event.key) {
    case 'ArrowLeft': placeAt(wrapIndex(current - 1)); break;
    case 'ArrowRight': placeAt(wrapIndex(current + 1)); break;
    case 'Home': placeAt(0); break;
    case 'End': placeAt(panels.length - 1); break;
    default: return;
  }
  event.preventDefault();
});
const visibility = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting && activePanel === entry.target) {
      activePanel.querySelector('video').pause();
      setActivePanel(null);
    }
  }
}, { root: reel });
panels.forEach(panel => visibility.observe(panel));
setRotation(enabled);
rotation.hidden = false;

const pairTopic = one('#pair-story');
const pairedPanels = all('.case-panel[data-pair]');
for (const panel of pairedPanels) {
  pairTopic.add(new Option(panel.querySelector('[data-topic]').textContent, panel.dataset.pair));
}

pairTopic.addEventListener('change', () => {
  const slug = pairTopic.value;
  const panel = document.getElementById('example-' + slug);
  one('#pair-game').textContent = panel.querySelector('dd').textContent;
  // The DIY case is labeled before/after GRPO in the paper. The appendix orders the other pairs by transition coherence.
  const trainingComparison = slug === 'craft';
  one('#grpo-before-title').textContent = trainingComparison ? 'Before GRPO' : 'Less coherent transition';
  one('#grpo-after-title').textContent = trainingComparison ? 'After GRPO' : 'More coherent transition';
  one('#pair-before').textContent = panel.dataset.beforeStory;
  one('#pair-after').textContent = panel.querySelector('.case-caption').textContent;
  for (const phase of ['before', 'after']) {
    const player = document.getElementById('grpo-' + phase);
    player.pause();
    const clip = slug + '-' + phase;
    player.poster = 'media/' + clip + '.webp';
    player.src = 'media/grpo/' + clip + '.mp4';
    player.load();
  }
});

const wideFidelity = matchMedia('(min-width: 760px)');
for (const player of all('[data-fidelity-film]')) {
  function fitComparison() {
    const layout = wideFidelity.matches ? 'wide' : 'grid';
    if (layout === player.dataset.layout) return;
    const position = player.currentTime;
    const playing = !player.paused;
    const base = 'media/fidelity-' + player.dataset.fidelityFilm + '-' + layout;
    player.dataset.layout = layout;
    player.width = wideFidelity.matches ? 1776 : 880;
    player.height = wideFidelity.matches ? 836 : 1688;
    player.poster = base + '.webp';
    player.src = base + '.mp4';
    if (position > 0) player.preload = 'auto';
    player.load();
    // Before metadata arrives, currentTime sets the start position of the new layout.
    if (position > 0) player.currentTime = position;
    if (playing) player.play().catch(() => {});
  }
  fitComparison();
  wideFidelity.addEventListener('change', fitComparison);
}
all('.study-filters').forEach((filters) => { filters.hidden = false; });

const comparisonTabs = all('.comparison-tabs [role="tab"]');
const comparisonArea = one('#comparisons');
const experiments = comparisonTabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));

function showExperiment(experiment) {
  for (const [index, panel] of experiments.entries()) {
    const selected = panel === experiment;
    if (!selected && !panel.hidden) {
      panel.querySelectorAll('video').forEach(video => video.pause());
    }
    panel.hidden = !selected;
    comparisonTabs[index].tabIndex = selected ? 0 : -1;
    comparisonTabs[index].setAttribute('aria-selected', String(selected));
  }
}

function visitExperiment(tab) {
  const panel = document.getElementById(tab.getAttribute('aria-controls'));
  showExperiment(panel);
  if (location.hash !== '#' + panel.id) history.pushState(null, '', '#' + panel.id);
}

for (const [index, tab] of comparisonTabs.entries()) {
  const panel = experiments[index];
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  tab.addEventListener('click', () => visitExperiment(tab));
  tab.addEventListener('keydown', event => {
    const last = comparisonTabs.length - 1;
    let next;
    switch (event.key) {
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break;
      case 'ArrowRight': next = index === last ? 0 : index + 1; break;
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      default: return;
    }
    event.preventDefault();
    comparisonTabs[next].focus({ preventScroll: true });
    visitExperiment(comparisonTabs[next]);
  });
}

function restoreExperiment() {
  const target = document.getElementById(location.hash.slice(1));
  const panel = target?.closest('[role="tabpanel"]');
  showExperiment(panel || experiments[0]);
  if (panel) {
    const destination = target === panel || target.classList.contains('panel-name') ? comparisonArea : target;
    destination.scrollIntoView({ block: 'start' });
  }
}
one('.comparison-tabs').hidden = false;
restoreExperiment();
window.addEventListener('hashchange', restoreExperiment);
