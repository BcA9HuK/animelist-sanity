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

let ALL = []; // массив всех записей манги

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

/* --- загрузка данных из Sanity --- */
async function loadAllManga(useCache = true) {
  const cacheKey = `sanity_manga_all`;
  
  if (useCache) {
    const cachedData = getCached(cacheKey);
    if (cachedData) {
      stats.textContent = `Загружено из кэша: ${cachedData.length} записей`;
      return cachedData;
    }
  }

  stats.textContent = "Загружаю список манги из Sanity...";
  
  try {
    const query = `*[_type == "manga"] | order(date desc) {
      _id,
      id,
      id_shiki,
      name_ru,
      name_orig,
      type,
      year,
      release_status,
      chapters,
      poster,
      genres,
      rating,
      status,
      date,
      myscore,
      score,
      anime_adaptation,
      description
    }`;
    
    const data = await sanityClient.fetch(query);
    
    // Преобразуем в формат совместимый со старым кодом
    const manga = data.map(item => ({
      id: item.id, // используем поле id из Sanity (manga-2, manga-3, и т.д.)
      idShiki: item.id_shiki,
      nameRu: item.name_ru,
      nameOrig: item.name_orig,
      type: item.type,
      year: item.year,
      releaseStatus: item.release_status,
      chapters: item.chapters,
      poster: urlForImage(item.poster),
      genresText: item.genres ? item.genres.join(', ') : '',
      ageRating: item.rating,
      status: item.status,
      date: item.date,
      myScore: item.myscore,
      score: item.score,
      animeAdaptId: item.anime_adaptation,
      descriptionHtml: item.description,
      firstDateTs: item.date ? parseDateTs(item.date) : 0
    }));
    
    setCached(cacheKey, manga);
    
    return manga;
  } catch (error) {
    console.error('Ошибка загрузки из Sanity:', error);
    throw error;
  }
}

function parseDateTs(str) {
  if (!str) return 0;
  const m = str.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!m) return 0;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  const ts = d.getTime();
  return Number.isFinite(ts) ? ts : 0;
}

/* --- создатель карточки --- */
function renderCard(item) {
  const node = tpl.content.cloneNode(true);
  const el = node.querySelector(".card");
  const img = node.querySelector(".cover");
  const title = node.querySelector(".title");
  const type = node.querySelector(".type");
  const chapters = node.querySelector(".chapters");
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

  img.src = item.poster || placeholder;
  img.alt = item.nameRu || item.nameOrig || "Manga";

  title.textContent = item.nameRu || item.nameOrig || "—";
  
  // Перевод типов
  const typeMap = {
    'manga': 'Манга',
    'manhwa': 'Манхва',
    'manhua': 'Маньхуа',
    'light_novel': 'Ранобэ',
    'novel': 'Новелла',
    'doujin': 'Додзинси',
    'one_shot': 'Ваншот'
  };
  type.textContent = typeMap[item.type] || item.type || "";
  
  chapters.textContent = item.chapters ? `${item.chapters} гл.` : "";
  yearEl.textContent = item.year || "";

  if (item.myScore != null) {
    scoreEl.textContent = `Оценка: ${item.myScore}`;
  } else {
    scoreEl.textContent = "Оценка: —";
  }

  if (item.score != null) {
    ratingEl.textContent = `⭐ ${item.score}`;
  } else {
    ratingEl.textContent = "⭐ —";
  }

  // Оборачиваем карточку в ссылку на подробную страницу манги
  const link = document.createElement("a");
  link.href = `manga_item.html?id=${encodeURIComponent(item.id)}`;
  link.className = "card-link";
  link.style.textDecoration = "none";
  link.style.display = "block";
  link.appendChild(el);

  return link;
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

  const typeFilter = document.getElementById("filter-type").value;
  if (typeFilter) {
    list = list.filter(item => (item.type || "").toLowerCase() === typeFilter.toLowerCase());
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
  stats.textContent = `Показано ${list.length} тайтлов манги.`;
}

/* --- инициализация --- */
async function init() {
  initTheme();

  try {
    reloadBtn.disabled = true;
    ALL = await loadAllManga(true);
    filterAndRender();
  } catch (err) {
    console.error(err);
    stats.textContent = "Ошибка при загрузке манги: " + err.message;
  } finally {
    reloadBtn.disabled = false;
  }
}

/* события UI */
qInput.addEventListener("input", debounce(filterAndRender, 160));
sortSel.addEventListener("change", filterAndRender);
document.getElementById("filter-type").addEventListener("change", filterAndRender);
reloadBtn.addEventListener("click", () => {
  ALL = [];
  const cacheKey = `sanity_manga_all`;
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
document.title = `Библиотека манги BcA9HuK`;
const titleManga = document.getElementById("page-title-manga");
if (titleManga) {
  titleManga.textContent = `Библиотека манги BcA9HuK`;
}

/* старт */
init();
