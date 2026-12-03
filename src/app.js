const STORAGE_KEYS = {
  favorites: 'arcadevault_favorites_v1',
  recent: 'arcadevault_recent_v1',
  customGames: 'arcadevault_custom_games_v1',
};

const state = {
  games: [],
  activeCategory: 'All',
  searchQuery: '',
  activeGameId: null,
  favorites: new Set(loadJsonStorage(STORAGE_KEYS.favorites, [])),
  recentIds: loadJsonStorage(STORAGE_KEYS.recent, []),
};

const els = {
  navLinks: document.querySelectorAll('.nav-link'),
  randomGameBtn: document.getElementById('randomGameBtn'),
  playerSection: document.getElementById('playerSection'),
  playerFrame: document.getElementById('playerFrame'),
  playerTitle: document.getElementById('playerTitle'),
  playerSub: document.getElementById('playerSub'),
  playerFavBtn: document.getElementById('playerFavBtn'),
  reloadFrameBtn: document.getElementById('reloadFrameBtn'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  closePlayerBtn: document.getElementById('closePlayerBtn'),
  iframeStage: document.getElementById('iframeStage'),
  heroPlayBtn: document.getElementById('heroPlayBtn'),
  heroTitle: document.getElementById('heroTitle'),
  heroDesc: document.getElementById('heroDesc'),
  heroImage: document.getElementById('heroImage'),
  heroFeatureName: document.getElementById('heroFeatureName'),
  heroFeatureMeta: document.getElementById('heroFeatureMeta'),
  metricCount: document.getElementById('metricCount'),
  metricFavs: document.getElementById('metricFavs'),
  recentSection: document.getElementById('recentSection'),
  recentStrip: document.getElementById('recentStrip'),
  clearRecentBtn: document.getElementById('clearRecentBtn'),
  resultCount: document.getElementById('resultCount'),
  searchInput: document.getElementById('searchInput'),
  filterBar: document.getElementById('filterBar'),
  gamesGrid: document.getElementById('gamesGrid'),
  emptyState: document.getElementById('emptyState'),
  emptyDesc: document.getElementById('emptyDesc'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  openAddModalBtn: document.getElementById('openAddModalBtn'),
  addModal: document.getElementById('addModal'),
  closeAddModalBtn: document.getElementById('closeAddModalBtn'),
  cancelAddBtn: document.getElementById('cancelAddBtn'),
  addGameForm: document.getElementById('addGameForm'),
  gameTitleInput: document.getElementById('gameTitleInput'),
  gameCategoryInput: document.getElementById('gameCategoryInput'),
  gameControlsInput: document.getElementById('gameControlsInput'),
  gameIframeInput: document.getElementById('gameIframeInput'),
  gameDescInput: document.getElementById('gameDescInput'),
  formError: document.getElementById('formError'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  toast: document.getElementById('toast'),
};

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('is-hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('is-hidden');
  }, 2600);
}

/**
 * Safely extracts a validated iframe specification from an HTML iframe string or URL.
 * Rejects javascript:, data:, or malformed URLs so untrusted inputs cannot execute scripts.
 */
function parseIframeSpec(rawInput, fallbackTitle) {
  const input = String(rawInput || '').trim();
  let src = '';
  let title = fallbackTitle || 'Game Frame';
  let allow = 'fullscreen';

  if (input.toLowerCase().includes('<iframe')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(input, 'text/html');
    const parsedFrame = doc.querySelector('iframe');
    if (parsedFrame) {
      src = (parsedFrame.getAttribute('src') || '').trim();
      title = (parsedFrame.getAttribute('title') || title).trim();
      allow = (parsedFrame.getAttribute('allow') || allow).trim();
    }
  } else {
    src = input;
  }

  const isSafeLocal = src.startsWith('/') && !src.startsWith('//');
  let isSafeHttp = false;
  try {
    const parsedUrl = new URL(src, window.location.origin);
    isSafeHttp = parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
  } catch {
    isSafeHttp = false;
  }

  if (!src || (!isSafeLocal && !isSafeHttp)) {
    return null;
  }

  return { src, title, allow };
}

function createSafeIframeElement(game) {
  const spec = parseIframeSpec(game.iframe || game.iframeSrc, game.title);
  if (!spec) return null;

  const iframe = document.createElement('iframe');
  iframe.src = spec.src;
  iframe.title = spec.title;
  iframe.allow = spec.allow;
  iframe.allowFullscreen = true;
  iframe.loading = 'eager';
  iframe.referrerPolicy = 'no-referrer';
  iframe.tabIndex = 0;
  return iframe;
}

function createInlineSvgCover(type, title) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 400 300');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${title} illustration`);

  const bg = document.createElementNS(svgNS, 'rect');
  bg.setAttribute('width', '400');
  bg.setAttribute('height', '300');
  bg.setAttribute('fill', '#131722');
  svg.appendChild(bg);

  if (type === 'svg:xo') {
    const gridColor = 'rgba(255,255,255,0.14)';
    [150, 250].forEach((x) => {
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', String(x));
      line.setAttribute('y1', '45');
      line.setAttribute('x2', String(x));
      line.setAttribute('y2', '255');
      line.setAttribute('stroke', gridColor);
      line.setAttribute('stroke-width', '4');
      svg.appendChild(line);
    });
    [115, 185].forEach((y) => {
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', '80');
      line.setAttribute('y1', String(y));
      line.setAttribute('x2', '320');
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', gridColor);
      line.setAttribute('stroke-width', '4');
      svg.appendChild(line);
    });

    const drawX = (cx, cy) => {
      const l1 = document.createElementNS(svgNS, 'line');
      l1.setAttribute('x1', String(cx - 18));
      l1.setAttribute('y1', String(cy - 18));
      l1.setAttribute('x2', String(cx + 18));
      l1.setAttribute('y2', String(cy + 18));
      l1.setAttribute('stroke', '#ff5a1f');
      l1.setAttribute('stroke-width', '8');
      l1.setAttribute('stroke-linecap', 'round');

      const l2 = document.createElementNS(svgNS, 'line');
      l2.setAttribute('x1', String(cx + 18));
      l2.setAttribute('y1', String(cy - 18));
      l2.setAttribute('x2', String(cx - 18));
      l2.setAttribute('y2', String(cy + 18));
      l2.setAttribute('stroke', '#ff5a1f');
      l2.setAttribute('stroke-width', '8');
      l2.setAttribute('stroke-linecap', 'round');

      svg.appendChild(l1);
      svg.appendChild(l2);
    };

    const drawO = (cx, cy) => {
      const c = document.createElementNS(svgNS, 'circle');
      c.setAttribute('cx', String(cx));
      c.setAttribute('cy', String(cy));
      c.setAttribute('r', '20');
      c.setAttribute('fill', 'none');
      c.setAttribute('stroke', '#38bdf8');
      c.setAttribute('stroke-width', '8');
      svg.appendChild(c);
    };

    drawX(115, 80);
    drawO(200, 80);
    drawX(200, 150);
    drawO(115, 220);
    drawX(285, 220);
  } else {
    const mid = document.createElementNS(svgNS, 'line');
    mid.setAttribute('x1', '200');
    mid.setAttribute('y1', '24');
    mid.setAttribute('x2', '200');
    mid.setAttribute('y2', '276');
    mid.setAttribute('stroke', 'rgba(255,255,255,0.16)');
    mid.setAttribute('stroke-width', '3');
    mid.setAttribute('stroke-dasharray', '10 10');
    svg.appendChild(mid);

    const p1 = document.createElementNS(svgNS, 'rect');
    p1.setAttribute('x', '46');
    p1.setAttribute('y', '95');
    p1.setAttribute('width', '14');
    p1.setAttribute('height', '86');
    p1.setAttribute('rx', '6');
    p1.setAttribute('fill', '#ff5a1f');
    svg.appendChild(p1);

    const p2 = document.createElementNS(svgNS, 'rect');
    p2.setAttribute('x', '340');
    p2.setAttribute('y', '128');
    p2.setAttribute('width', '14');
    p2.setAttribute('height', '86');
    p2.setAttribute('rx', '6');
    p2.setAttribute('fill', '#38bdf8');
    svg.appendChild(p2);

    const trail = document.createElementNS(svgNS, 'line');
    trail.setAttribute('x1', '140');
    trail.setAttribute('y1', '170');
    trail.setAttribute('x2', '252');
    trail.setAttribute('y2', '126');
    trail.setAttribute('stroke', 'rgba(244,244,245,0.22)');
    trail.setAttribute('stroke-width', '4');
    trail.setAttribute('stroke-dasharray', '6 6');
    svg.appendChild(trail);

    const ball = document.createElementNS(svgNS, 'circle');
    ball.setAttribute('cx', '256');
    ball.setAttribute('cy', '124');
    ball.setAttribute('r', '10');
    ball.setAttribute('fill', '#f4f4f5');
    svg.appendChild(ball);
  }

  return svg;
}

function buildThumbnailNode(game) {
  if (typeof game.thumbnail === 'string' && game.thumbnail.startsWith('svg:')) {
    return createInlineSvgCover(game.thumbnail, game.title);
  }

  if (game.thumbnail) {
    const img = document.createElement('img');
    img.src = game.thumbnail;
    img.alt = `${game.title} cover artwork`;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      const parent = img.parentElement;
      if (parent) {
        parent.replaceChildren(createCoverFallback(game.title));
      }
    });
    return img;
  }

  return createCoverFallback(game.title);
}

function createCoverFallback(title) {
  const box = document.createElement('div');
  box.className = 'cover-fallback';

  const svgNS = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(svgNS, 'svg');
  icon.setAttribute('width', '32');
  icon.setAttribute('height', '32');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', '#ff5a1f');
  icon.setAttribute('stroke-width', '2');

  const rect = document.createElementNS(svgNS, 'rect');
  rect.setAttribute('x', '2');
  rect.setAttribute('y', '6');
  rect.setAttribute('width', '20');
  rect.setAttribute('height', '12');
  rect.setAttribute('rx', '3');
  icon.appendChild(rect);

  const label = document.createElement('span');
  label.textContent = title;

  box.appendChild(icon);
  box.appendChild(label);
  return box;
}

function getFilteredGames() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.games.filter((game) => {
    const matchesCategory =
      state.activeCategory === 'All'
        ? true
        : state.activeCategory === 'Favorites'
          ? state.favorites.has(game.id)
          : game.category.toLowerCase() === state.activeCategory.toLowerCase();

    if (!matchesCategory) return false;
    if (!q) return true;

    const haystack = `${game.title} ${game.category} ${game.description || ''} ${game.controls || ''}`.toLowerCase();
    return haystack.includes(q);
  });
}

function renderMetrics() {
  els.metricCount.textContent = String(state.games.length);
  els.metricFavs.textContent = String(state.favorites.size);
}

function renderHero() {
  const featured = state.games.find((g) => g.featured) || state.games[0];
  if (!featured) return;

  els.heroFeatureName.textContent = featured.title;
  els.heroFeatureMeta.textContent = `${featured.category} · ${featured.players || '1 Player'}`;
  els.heroPlayBtn.textContent = `Play ${featured.title}`;
  els.heroPlayBtn.onclick = () => launchGame(featured.id);

  if (featured.thumbnail && !featured.thumbnail.startsWith('svg:')) {
    els.heroImage.src = featured.thumbnail;
    els.heroImage.alt = `${featured.title} featured artwork`;
  }
}

function renderRecent() {
  const recentGames = state.recentIds
    .map((id) => state.games.find((g) => g.id === id))
    .filter(Boolean)
    .slice(0, 4);

  if (recentGames.length === 0) {
    els.recentSection.classList.add('is-hidden');
    els.recentStrip.replaceChildren();
    return;
  }

  els.recentSection.classList.remove('is-hidden');
  const fragment = document.createDocumentFragment();

  recentGames.forEach((game) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'recent-item';
    btn.addEventListener('click', () => launchGame(game.id));

    const thumb = document.createElement('div');
    thumb.className = 'recent-thumb';
    thumb.appendChild(buildThumbnailNode(game));

    const info = document.createElement('div');
    info.className = 'recent-info';

    const name = document.createElement('span');
    name.className = 'recent-name';
    name.textContent = game.title;

    const cat = document.createElement('span');
    cat.className = 'recent-cat';
    cat.textContent = game.category;

    info.appendChild(name);
    info.appendChild(cat);
    btn.appendChild(thumb);
    btn.appendChild(info);
    fragment.appendChild(btn);
  });

  els.recentStrip.replaceChildren(fragment);
}

function createHeartSvg(filled) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', filled ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute(
    'd',
    'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z'
  );
  svg.appendChild(path);
  return svg;
}

function renderCatalog() {
  const filtered = getFilteredGames();
  els.resultCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'game' : 'games'}`;

  if (filtered.length === 0) {
    els.gamesGrid.replaceChildren();
    els.emptyState.classList.remove('is-hidden');
    els.emptyDesc.textContent =
      state.activeCategory === 'Favorites' && state.favorites.size === 0
        ? 'Mark any game as a favorite to pin it here for quick access.'
        : 'Try clearing your search or switching back to all categories.';
    return;
  }

  els.emptyState.classList.add('is-hidden');
  const fragment = document.createDocumentFragment();

  filtered.forEach((game) => {
    const isFav = state.favorites.has(game.id);
    const isPlaying = state.activeGameId === game.id;

    const card = document.createElement('article');
    card.className = 'game-card' + (isPlaying ? ' is-playing' : '');

    const media = document.createElement('div');
    media.className = 'card-media';
    media.appendChild(buildThumbnailNode(game));
    media.addEventListener('click', () => launchGame(game.id));

    const body = document.createElement('div');
    body.className = 'card-body';

    const header = document.createElement('div');
    header.className = 'card-header';

    const h3 = document.createElement('h3');
    h3.className = 'card-title';
    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'card-title-btn';
    titleBtn.textContent = game.title;
    titleBtn.addEventListener('click', () => launchGame(game.id));
    h3.appendChild(titleBtn);

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav-icon-btn';
    favBtn.setAttribute('aria-pressed', String(isFav));
    favBtn.setAttribute('aria-label', isFav ? `Remove ${game.title} from favorites` : `Favorite ${game.title}`);
    favBtn.appendChild(createHeartSvg(isFav));
    favBtn.addEventListener('click', () => toggleFavorite(game.id));

    header.appendChild(h3);
    header.appendChild(favBtn);

    const meta = document.createElement('p');
    meta.className = 'card-meta';
    meta.textContent = `${game.category} · ${game.players || '1 Player'}`;

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = game.description || 'Launch this iframe game directly in your browser.';

    const footer = document.createElement('div');
    footer.className = 'card-footer';

    const hint = document.createElement('span');
    hint.className = 'card-controls-hint';
    hint.textContent = game.controls || 'Keyboard / Mouse';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'btn btn-primary play-btn';
    playBtn.textContent = isPlaying ? 'Playing' : 'Play';
    playBtn.addEventListener('click', () => launchGame(game.id));

    footer.appendChild(hint);
    footer.appendChild(playBtn);

    body.appendChild(header);
    body.appendChild(meta);
    body.appendChild(desc);
    body.appendChild(footer);

    card.appendChild(media);
    card.appendChild(body);
    fragment.appendChild(card);
  });

  els.gamesGrid.replaceChildren(fragment);
}

function syncCategoryControls(category) {
  state.activeCategory = category;

  els.filterBar.querySelectorAll('.filter-tab').forEach((tab) => {
    const active = tab.dataset.category === category;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  els.navLinks.forEach((link) => {
    const active = link.dataset.navCategory === category;
    link.classList.toggle('is-active', active);
  });

  renderCatalog();
}

function launchGame(gameId) {
  const game = state.games.find((g) => g.id === gameId);
  if (!game) return;

  const iframe = createSafeIframeElement(game);
  if (!iframe) {
    showToast('Invalid iframe source URL in catalog.');
    return;
  }

  state.activeGameId = game.id;
  els.playerTitle.textContent = game.title;
  els.playerSub.textContent = `${game.category} · ${game.controls || 'Keyboard / Mouse'}`;

  const isFav = state.favorites.has(game.id);
  els.playerFavBtn.setAttribute('aria-pressed', String(isFav));
  els.playerFavBtn.textContent = isFav ? 'Favorited' : 'Favorite';

  els.iframeStage.replaceChildren(iframe);
  els.playerSection.classList.remove('is-hidden');

  state.recentIds = [game.id, ...state.recentIds.filter((id) => id !== game.id)].slice(0, 4);
  saveJsonStorage(STORAGE_KEYS.recent, state.recentIds);

  renderRecent();
  renderCatalog();

  els.playerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  iframe.addEventListener('load', () => {
    try {
      iframe.focus();
    } catch {
      // Cross-origin focus ignored
    }
  });
}

function closePlayer() {
  state.activeGameId = null;
  els.iframeStage.replaceChildren();
  els.playerSection.classList.add('is-hidden');
  renderCatalog();
}

function toggleFavorite(gameId) {
  if (state.favorites.has(gameId)) {
    state.favorites.delete(gameId);
  } else {
    state.favorites.add(gameId);
  }
  saveJsonStorage(STORAGE_KEYS.favorites, Array.from(state.favorites));

  if (state.activeGameId === gameId) {
    const isFav = state.favorites.has(gameId);
    els.playerFavBtn.setAttribute('aria-pressed', String(isFav));
    els.playerFavBtn.textContent = isFav ? 'Favorited' : 'Favorite';
  }

  renderMetrics();
  renderCatalog();
}

function openAddModal() {
  els.formError.classList.add('is-hidden');
  els.addModal.classList.remove('is-hidden');
  els.gameTitleInput.focus();
}

function closeAddModal() {
  els.addModal.classList.add('is-hidden');
  els.addGameForm.reset();
}

function handleAddGameSubmit(event) {
  event.preventDefault();
  const title = els.gameTitleInput.value.trim();
  const category = els.gameCategoryInput.value;
  const controls = els.gameControlsInput.value.trim() || 'Keyboard / Mouse';
  const rawIframe = els.gameIframeInput.value.trim();
  const description = els.gameDescInput.value.trim() || 'Custom iframe game added to your local library.';

  const spec = parseIframeSpec(rawIframe, title);
  if (!spec) {
    els.formError.textContent = 'Enter a valid http(s) URL, relative path, or <iframe> tag.';
    els.formError.classList.remove('is-hidden');
    return;
  }

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-game';
  const id = `${slug}-${Date.now().toString(36)}`;
  const normalizedIframe = `<iframe src="${spec.src.replace(/"/g, '&quot;')}" title="${title.replace(/"/g, '&quot;')}" allowfullscreen></iframe>`;

  const newGame = {
    id,
    title,
    category,
    description,
    controls,
    players: '1 Player',
    thumbnail: null,
    featured: false,
    iframe: normalizedIframe,
  };

  const savedCustom = loadJsonStorage(STORAGE_KEYS.customGames, []);
  savedCustom.unshift(newGame);
  saveJsonStorage(STORAGE_KEYS.customGames, savedCustom);

  state.games.unshift(newGame);
  renderMetrics();
  renderCatalog();
  closeAddModal();
  launchGame(newGame.id);
  showToast(`Added "${title}" to your library.`);
}

async function init() {
  try {
    const response = await fetch('/games.json');
    if (!response.ok) throw new Error('Failed to load games.json');
    const catalogGames = await response.json();
    const customGames = loadJsonStorage(STORAGE_KEYS.customGames, []);
    state.games = [...customGames, ...(Array.isArray(catalogGames) ? catalogGames : [])];
  } catch {
    state.games = loadJsonStorage(STORAGE_KEYS.customGames, []);
    showToast('Could not load games.json catalog.');
  }

  renderMetrics();
  renderHero();
  renderRecent();
  renderCatalog();
}

// Event Listeners
els.navLinks.forEach((link) => {
  link.addEventListener('click', () => {
    const category = link.dataset.navCategory || 'All';
    syncCategoryControls(category);
    document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
  });
});

els.filterBar.addEventListener('click', (event) => {
  const btn = event.target.closest('.filter-tab');
  if (!btn) return;
  syncCategoryControls(btn.dataset.category || 'All');
});

els.searchInput.addEventListener('input', (event) => {
  state.searchQuery = event.target.value;
  renderCatalog();
});

els.resetFiltersBtn.addEventListener('click', () => {
  state.searchQuery = '';
  els.searchInput.value = '';
  syncCategoryControls('All');
});

els.randomGameBtn.addEventListener('click', () => {
  if (state.games.length === 0) return;
  const pool = state.games.length > 1
    ? state.games.filter((g) => g.id !== state.activeGameId)
    : state.games;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (pick) launchGame(pick.id);
});

els.playerFavBtn.addEventListener('click', () => {
  if (state.activeGameId) toggleFavorite(state.activeGameId);
});

els.reloadFrameBtn.addEventListener('click', () => {
  if (state.activeGameId) launchGame(state.activeGameId);
});

els.fullscreenBtn.addEventListener('click', async () => {
  const target = els.iframeStage.querySelector('iframe') || els.playerFrame;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (target.requestFullscreen) {
      await target.requestFullscreen();
    }
  } catch {
    showToast('Fullscreen was blocked by browser policy.');
  }
});

els.closePlayerBtn.addEventListener('click', closePlayer);

els.clearRecentBtn.addEventListener('click', () => {
  state.recentIds = [];
  saveJsonStorage(STORAGE_KEYS.recent, []);
  renderRecent();
});

els.openAddModalBtn.addEventListener('click', openAddModal);
els.closeAddModalBtn.addEventListener('click', closeAddModal);
els.cancelAddBtn.addEventListener('click', closeAddModal);
els.addModal.addEventListener('click', (event) => {
  if (event.target === els.addModal) closeAddModal();
});
els.addGameForm.addEventListener('submit', handleAddGameSubmit);

els.exportJsonBtn.addEventListener('click', async () => {
  const jsonText = JSON.stringify(state.games, null, 2);
  try {
    await navigator.clipboard.writeText(jsonText);
    showToast('Copied games JSON to clipboard.');
  } catch {
    showToast('Clipboard access unavailable.');
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !els.addModal.classList.contains('is-hidden')) {
    closeAddModal();
  }
});

init();
