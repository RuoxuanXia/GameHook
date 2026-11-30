const one = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];

const pending = new WeakMap();

// A fresh source can report metadata after a reader has already chosen another clip.
function cancelSeek(player) {
  const request = pending.get(player);
  if (request) player.removeEventListener('loadedmetadata', request);
  pending.delete(player);
}
function playAt(player, time) {
  cancelSeek(player);
  function seek() {
    pending.delete(player);
    const end = Number.isFinite(player.duration) ? Math.max(0, player.duration - .04) : time;
    player.currentTime = Math.min(time, end);
  }
  if (player.readyState >= HTMLMediaElement.HAVE_METADATA) {
    seek();
  } else {
    pending.set(player, seek);
    player.addEventListener('loadedmetadata', seek, { once: true });
  }
  player.play().catch((error) => {
    if (error.name !== 'AbortError') player.focus();
  });
}

const players = all('video');
players.forEach((active) => active.addEventListener('play', () => {
  if (active.paused) return;
  const group = active.closest('[data-playback-group]');
  for (const other of players) {
    if (other === active || other.paused) continue;
    if (group && group.contains(other)) {
      if (!active.muted) other.muted = true;
    } else {
      other.pause();
    }
  }
}));

const film = one('#research-film');
if (film && matchMedia('(prefers-reduced-motion: reduce)').matches) {
  film.autoplay = false;
  film.pause();
}

all('.intro-zoom').forEach((button) => {
  const frame = document.getElementById(button.getAttribute('aria-controls'));
  const enlargeLabel = button.textContent.trim();
  button.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M7.3 10h5.4"/><path class="zoom-plus" d="M10 7.3v5.4"/></svg>';
  button.setAttribute('aria-label', enlargeLabel);
  button.setAttribute('aria-expanded', 'false');
  button.hidden = false;
  button.addEventListener('click', () => {
    const enlarged = frame.classList.toggle('is-enlarged');
    button.setAttribute('aria-expanded', String(enlarged));
    button.setAttribute('aria-label', enlarged ? 'Fit to screen' : enlargeLabel);
    if (enlarged) {
      frame.tabIndex = 0;
      frame.focus({ preventScroll: true });
    } else {
      frame.removeAttribute('tabindex');
      frame.scrollLeft = 0;
    }
  });
});

// Keep links from the original single-page site working when opened or revisited.
if (document.body.classList.contains('overview')) {
  const oldPages = {
    cases: 'examples.html', comparisons: 'examples.html', grpo: 'examples.html', fidelity: 'examples.html',
    approach: 'method.html', evidence: 'results.html',
    'trial-title': 'results.html', 'offline-title': 'results.html', 'expert-title': 'results.html'
  };
  function openFormerSection() {
    const anchor = location.hash.slice(1);
    const caseAnchor = /^(choose|example|case)-(farm|king|makeup|lunch|detour)$/.test(anchor);
    const target = caseAnchor ? 'examples.html' : Object.hasOwn(oldPages, anchor) ? oldPages[anchor] : null;
    if (!target) return;
    const url = new URL(target, location.href);
    url.search = location.search;
    url.hash = anchor;
    location.replace(url.href);
  }
  openFormerSection();
  addEventListener('hashchange', openFormerSection);
}
