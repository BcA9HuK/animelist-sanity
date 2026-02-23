// Настройка Sanity
const SANITY_PROJECT_ID = "5zwzqzza";
const SANITY_DATASET = "production";
const SANITY_API_VERSION = "2024-01-01";
const CACHE_TTL = 60 * 60 * 1000; // Кэш на 1 час

const grid = document.getElementById("grid");
const stats = document.getElementById("stats");
const tpl = document.getElementById("card-tpl");
const qInput = document.getElementById("q");
const sortSel = document.getElementById("sort");
const reloadBtn = document.getElementById("reload");
const empty = document.getElementById("empty");
const themeBtn = document.getElementById("theme-toggle");
const filterType = document.getElementById("filter-type");

let ALL = []; // массив всех записей фильмов/сериалов/дорам/мультфильмов

/* --- Sanity Client --- */
function createSanityClient() {
  const baseUrl = `https://${SANITY_PROJECT_ID}.apicdn.sanity.io/v${SANITY_API_VERSION}/data/query/${SANITY_DATASET}`;
  
  return {
    async fetch(query) {
      const url = `${baseUrl}?query=${encodeURIComponent(query)}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Sanity error: ${response.status}`);
      }
      const data = await response.json();
      return data.result;
    }
  };
}

const sanityClient = createSanityClient();

/* --- Sanity Image URL Builder --- */
function urlForImage(source) {
  if (!source || !source.asset) return null;
  
  const ref = source.asset._ref;
  const [, assetId, dimensions, format] = ref.split('-');
  
  return `https://cdn.sanity.io/images/${SANITY_PROJECT_ID}/${SANITY_DATASET}/${assetId}-${dimensions}.${format}`;
}

/* --- тема --- */
function applyTheme(theme) {
  const isLight = theme === "light";
  document.documentElement.classList.toggle("theme-light", isLight);
  if (themeBtn) {
    themeBtn.textContent = isLight ? "Тёмная тема" : "Светлая тема";
  }
}

function getThemeKey() {
  const path = window.location.pathname;
  if (path.includes('/animeList')) {
    return 'theme-animeList';
  }
  const match = path.match(/\/([^\/]+)/);
  const projectName = match ? match[1] : 'default';
  return `theme-${projectName}`;
}

function handleThemeToggle() {
  const themeKey = getThemeKey();
  const next = document.documentElement.classList.contains("theme-light") ? "dark" : "light";
  localStorage.setItem(themeKey, next);
  applyTheme(next);
}

function initTheme() {
  const themeKey = getThemeKey();
  const saved = localStorage.getItem(themeKey) === "light" ? "light" : "dark";
  applyTheme(saved);
  if (themeBtn) {
    themeBtn.removeEventListener("click", handleThemeToggle);
    themeBtn.addEventListener("click", handleThemeToggle);
  }
}

/* --- кэширование --- */
function getCached(key) {
  try {
    const cached = localStorage.getItem(key);
    if (!cached) return null;
    const { value, timestamp } = JSON.parse(cached);
    if (Date.now() - timestamp > CACHE_TTL) {
      localStorage.removeItem(key);
      return null;
    }
    return value;
  } catch (e) {
    return null;
  }
}

function setCached(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify({ value, timestamp: Date.now() }));
  } catch (e) {
    console.warn("Не удалось сохранить в кэш:", e);
  }
}

function parseFirstDateTs(str) {
  if (!str) return 0;
  const m = str.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!m) return 0;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  const ts = d.getTime();
  return Number.isFinite(ts) ? ts : 0;
}

/* --- загрузка данных из Sanity --- */
async function loadAllMovies(useCache = true) {
  const cacheKey = `sanity_movies_all`;
  
  if (useCache) {
    const cachedData = getCached(cacheKey);
    if (cachedData) {
      stats.textContent = `Загружено из кэша: ${cachedData.length} записей`;
      return cachedData;
    }
  }

  stats.textContent = "Загружаю список из Sanity...";
  
  try {
    const query = `*[_type == "movie"] | order(watchDate desc) {
      _id,
      id,
      name_ru,
      name_orig,
      type,
      country,
      year,
      duration,
      poster,
      genres,
      rating,
      status,
      watchDate,
      voiceover,
      myscore,
      score,
      note,
      description
    }`;
    
    const data = await sanityClient.fetch(query);
    
    // Преобразуем в формат совместимый со старым кодом
    const movies = data.map(item => ({
      id: item.id,
      nameRu: item.name_ru,
      nameOrig: item.name_orig,
      type: item.type,
      country: item.country,
      year: item.year,
      duration: item.duration,
      poster: urlForImage(item.poster),
      genresText: item.genres ? item.genres.join(', ') : '',
      rating: item.rating,
      status: item.status,
      date: item.watchDate,
      voiceover: item.voiceover,
      myScore: item.myscore,
      score: item.score,
      note: item.note,
      descriptionText: item.description,
      firstDateTs: item.watchDate ? parseFirstDateTs(item.watchDate) : 0
    }));
    
    setCached(cacheKey, movies);
    
    return movies;
  } catch (error) {
    console.error('Ошибка загрузки из Sanity:', error);
    throw error;
  }
}

/* --- создатель карточки --- */
function renderCard(item) {
  const node = tpl.content.cloneNode(true);
  const el = node.querySelector(".card");
  const img = node.querySelector(".cover");
  const title = node.querySelector(".title");
  const type = node.querySelector(".type");
  const chapters = node.querySelector(".chapters");
  const episodes = node.querySelector(".episodes");
  const yearEl = node.querySelector(".year");
  const scoreEl = node.querySelector(".score");
  const ratingEl = node.querySelector(".rating");

  const placeholder = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='600'>
       <rect width='100%' height='100%' fill='#2b2b2b'/>
       <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle'
             font-size='20' fill='#999'>No image</text>
     </svg>`
  )}`;

  img.onerror = function() {
    this.src = placeholder;
    this.onerror = null;
  };
  img.src = item.poster || placeholder;
  img.alt = item.nameRu || item.nameOrig || "Title";

  title.textContent = item.nameRu || item.nameOrig || "—";
  
  // Перевод типов
  const typeMap = {
    'movie': 'Фильм',
    'series': 'Сериал',
    'miniseries': 'Мини-сериал',
    'documentary': 'Документальный',
    'cartoon': 'М/Ф',
    'dorama': 'Дорама'
  };
  type.textContent = typeMap[item.type] || item.type || "";
  
  if (chapters) chapters.textContent = "";
  
  if (episodes) {
    episodes.textContent = item.duration || "";
    if (!item.duration || item.duration === "-") {
      episodes.textContent = "";
    }
  }
  
  yearEl.textContent = item.year || "";
  if (!item.year || item.year === "-") {
    yearEl.textContent = "";
  }
  if (!item.type || item.type === "-") {
    type.textContent = "";
  }

  if (item.myScore != null) {
    scoreEl.textContent = `Оценка: ${item.myScore}`;
  } else {
    scoreEl.textContent = "Оценка: —";
  }

  if (item.score != null) {
    ratingEl.textContent = `⭐ ${item.score.toFixed(2)}`;
  } else {
    ratingEl.textContent = "⭐ —";
  }

  const link = document.createElement("a");
  link.href = `moves_item.html?id=${encodeURIComponent(item.id)}`;
  link.className = "card-link";
  link.style.textDecoration = "none";
  link.style.display = "block";
  link.appendChild(el);

  return link;
}

/* --- подсчёт статистики --- */
function calculateStats(list) {
  const stats = {
    films: 0,
    series: 0,
    dramas: 0,
    cartoons: 0,
    total: list.length
  };

  list.forEach(item => {
    const type = (item.type || "").toLowerCase();
    if (type.includes("cartoon") || type === "cartoon") {
      stats.cartoons++;
    } else if (type.includes("dorama") || type === "dorama") {
      stats.dramas++;
    } else if (type.includes("series") || type === "series" || type === "miniseries") {
      stats.series++;
    } else if (type.includes("movie") || type === "movie") {
      stats.films++;
    }
  });

  return stats;
}

/* --- фильтрация и сортировка --- */
function filterAndRender() {
  let list = ALL.slice();

  const q = qInput.value.trim().toLowerCase();
  if (q) {
    list = list.filter(item => {
      const haystack = [
        item.nameRu || "",
        item.nameOrig || "",
        item.genresText || ""
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  const typeFilter = filterType.value;
  if (typeFilter) {
    list = list.filter(item => {
      const itemType = (item.type || "").toLowerCase();
      const filterTypeLower = typeFilter.toLowerCase();
      
      if (filterTypeLower === "фильмы" || filterTypeLower === "movie") {
        return itemType === "movie";
      } else if (filterTypeLower === "сериалы" || filterTypeLower === "series") {
        return itemType === "series" || itemType === "miniseries";
      } else if (filterTypeLower === "дорамы" || filterTypeLower === "dorama") {
        return itemType === "dorama";
      } else if (filterTypeLower === "м/ф" || filterTypeLower === "cartoon") {
        return itemType === "cartoon";
      }
      return itemType === filterTypeLower;
    });
  }

  const mode = sortSel.value;
  list.sort((a, b) => {
    if (mode === "my_score_desc") return (b.myScore || 0) - (a.myScore || 0);
    if (mode === "my_score_asc") return (a.myScore || 0) - (b.myScore || 0);
    if (mode === "date_desc") return (b.firstDateTs || 0) - (a.firstDateTs || 0);
    if (mode === "date_asc") return (a.firstDateTs || 0) - (b.firstDateTs || 0);

    const A = (a.nameRu || a.nameOrig || "").toLowerCase();
    const B = (b.nameRu || b.nameOrig || "").toLowerCase();
    if (mode === "name_az") return A.localeCompare(B);
    if (mode === "name_za") return B.localeCompare(A);

    return 0;
  });

  grid.innerHTML = "";
  if (!list.length) {
    empty.hidden = false;
    stats.textContent = "Ничего не показано.";
    return;
  } else {
    empty.hidden = true;
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < list.length; i++) {
    const card = renderCard(list[i]);
    card.style.animationDelay = `${i * 0.03}s`;
    frag.appendChild(card);
  }
  grid.appendChild(frag);

  const statsData = calculateStats(list);
  stats.textContent = `Показано ${list.length} тайтлов. Фильмы: ${statsData.films}, Сериалы: ${statsData.series}, Дорамы: ${statsData.dramas}, Мультфильмы: ${statsData.cartoons}`;
}

/* --- инициализация --- */
async function init() {
  initTheme();

  try {
    reloadBtn.disabled = true;
    ALL = await loadAllMovies(true);
    filterAndRender();
  } catch (err) {
    console.error(err);
    stats.textContent = "Ошибка при загрузке: " + err.message;
  } finally {
    reloadBtn.disabled = false;
  }
}

/* события UI */
qInput.addEventListener("input", debounce(filterAndRender, 160));
sortSel.addEventListener("change", filterAndRender);
filterType.addEventListener("change", filterAndRender);
reloadBtn.addEventListener("click", () => {
  ALL = [];
  const cacheKey = `sanity_movies_all`;
  localStorage.removeItem(cacheKey);
  init();
});

/* простая debounce */
function debounce(fn, time = 150) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), time);
  };
}

/* вставка никнейма в заголовки */
document.title = `Библиотека фильмов/сериалов BcA9HuK`;
const titleMoves = document.getElementById("page-title-manga");
if (titleMoves) {
  titleMoves.textContent = `Библиотека фильмов/сериалов BcA9HuK`;
}

/* старт */
init();
