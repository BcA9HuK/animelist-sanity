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

let ALL = []; // массив всех аниме

/* --- Sanity Client --- */
function createSanityClient() {
  // Используем публичный CDN endpoint (без CORS проблем)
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
  // Формат: image-{assetId}-{dimensions}-{format}
  // Пример: image-abc123-300x450-jpg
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
  const match = path.match(/\/([^\/]+)/);
  const projectName = match ? match[1] : 'default';
  if (projectName === 'animeList' || path.includes('/animeList')) {
    return 'theme-animeList';
  }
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
async function loadAllAnime(useCache = true) {
  const cacheKey = `sanity_anime_completed`;
  
  // Очищаем старый кэш без addedDate (если есть)
  const cached = getCached(cacheKey);
  if (cached && cached.length > 0 && !cached[0].addedDate) {
    localStorage.removeItem(cacheKey);
  }
  
  // Проверяем кэш
  if (useCache) {
    const cachedData = getCached(cacheKey);
    if (cachedData) {
      stats.textContent = `Загружено из кэша: ${cachedData.length} записей`;
      return cachedData;
    }
  }

  stats.textContent = "Загружаю список из Sanity...";
  
  try {
    const query = `*[_type == "anime" && status == "completed"] | order(addedDate desc) {
      _id,
      id,
      name_ru,
      name_en,
      name_jp,
      type,
      episodes,
      year,
      score,
      myscore,
      rating,
      poster,
      genres,
      studio,
      status,
      addedDate
    }`;
    
    const data = await sanityClient.fetch(query);
    
    // Преобразуем в формат совместимый со старым кодом
    const anime = data.map(item => ({
      id: item.id,
      rate_id: item.id, // для совместимости
      addedDate: item.addedDate, // дата добавления из Sanity
      score: item.myscore,
      anime: {
        id: item.id,
        russian: item.name_ru,
        name: item.name_en || item.name_ru,
        english: item.name_en,
        japanese: item.name_jp,
        kind: item.type?.toLowerCase(),
        episodes: item.episodes,
        score: item.score,
        aired_on: item.year ? `${item.year}-01-01` : null,
        genres: item.genres ? item.genres.map(g => typeof g === 'string' ? { name: g } : g) : [],
        image: {
          preview: urlForImage(item.poster),
          original: urlForImage(item.poster)
        }
      }
    }));
    
    // Сохраняем в кэш
    setCached(cacheKey, anime);
    
    return anime;
  } catch (error) {
    console.error('Ошибка загрузки из Sanity:', error);
    throw error;
  }
}

/* --- создатель карточки --- */
function renderCard(rate) {
  const anime = rate.anime || {};
  const node = tpl.content.cloneNode(true);
  const el = node.querySelector(".card");
  const img = node.querySelector(".cover");
  const title = node.querySelector(".title");
  const type = node.querySelector(".type");
  const episodes = node.querySelector(".episodes");
  const yearEl = node.querySelector(".year");
  const score = node.querySelector(".score");
  const rating = node.querySelector(".rating");
  const genres = node.querySelector(".genres");

  // Постер из Sanity
  const imgUrl = anime.image?.preview || anime.image?.original;
  const placeholder = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='600'>
       <rect width='100%' height='100%' fill='#2b2b2b'/>
       <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle'
             font-size='20' fill='#999'>No image</text>
     </svg>`
  )}`;

  img.src = imgUrl || placeholder;
  img.alt = anime.russian || anime.name || "Anime";

  title.textContent = anime.russian || anime.name || "—";
  type.textContent = anime.kind ? anime.kind.toUpperCase() : "";
  episodes.textContent = anime.episodes ? `${anime.episodes} эп.` : "";
  const year = anime.aired_on ? anime.aired_on.slice(0, 4) : "";
  yearEl.textContent = year;
  score.textContent = rate.score ? `Оценка: ${rate.score}` : "Оценка: —";
  rating.textContent = anime.score ? `⭐ ${anime.score}` : "⭐ —";

  // Жанры не показываем на главной (только на детальной странице)
  genres.textContent = "";

  // Оборачиваем карточку в ссылку
  const link = document.createElement("a");
  link.href = `anime/anime.html?id=${anime.id}`;
  link.className = "card-link";
  link.style.textDecoration = "none";
  link.style.display = "block";
  link.appendChild(el);

  return link;
}

/* --- подсчёт статистики --- */
function calculateStats(list) {
  const stats = {
    tv: 0,
    movie: 0,
    ova: 0,
    ona: 0,
    special: 0,
    tv_special: 0,
    episodes: 0,
    days: 0,
    hours: 0
  };

  list.forEach(rate => {
    const anime = rate.anime || {};
    const kind = anime.kind ? anime.kind.toLowerCase() : "";
    const episodes = anime.episodes || 0;

    if (kind === "tv") stats.tv++;
    else if (kind === "movie") stats.movie++;
    else if (kind === "ova") stats.ova++;
    else if (kind === "ona") stats.ona++;
    else if (kind === "special") stats.special++;
    else if (kind === "tv_special") {
      stats.tv_special++;
      stats.special++;
    }

    stats.episodes += episodes;
  });

  const hours = (stats.episodes * 24) / 60;
  stats.hours = hours.toFixed(1);
  stats.days = (hours / 24).toFixed(2);

  return stats;
}

/* --- рендер всех карточек --- */
async function renderAll(list) {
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

  // Показываем статистику
  const statsData = calculateStats(list);
  const typeLabelMap = {
    "": "Тайтлов",
    tv: "Сериалов",
    movie: "Фильмов",
    ova: "OVA",
    ona: "ONA",
    special: "Спешлов",
    tv_special: "TV Special"
  };
  const currentType = (filterType.value || "").toLowerCase();
  const titleLabel = typeLabelMap[currentType] || "Тайтлов";
  const totalTitles =
    statsData.tv +
    statsData.movie +
    statsData.ova +
    statsData.ona +
    statsData.special;

  stats.innerHTML = `
    <span class="stats-item"><strong>${titleLabel}:</strong> ${totalTitles}</span>
    <span class="stats-separator">/</span>
    <span class="stats-item"><strong>Эпизодов:</strong> ${statsData.episodes}</span>
    <span class="stats-separator">/</span>
    <span class="stats-item"><strong>Дней:</strong> ${statsData.days} <span class="stats-muted">(≈ ${statsData.hours} ч)</span></span>
  `;
}

/* --- работа с URL параметрами --- */
function updateURL() {
  const params = new URLSearchParams();
  
  const q = qInput.value.trim();
  if (q) params.set("q", q);
  
  const type = filterType.value;
  if (type) params.set("type", type);
  
  const sort = sortSel.value;
  if (sort && sort !== "date") params.set("sort", sort);
  
  const newURL = params.toString() 
    ? `${window.location.pathname}?${params.toString()}`
    : window.location.pathname;
  
  window.history.replaceState({}, "", newURL);
}

function loadFilters() {
  const saved = sessionStorage.getItem("filters");
  if (saved) {
    try {
      const filters = JSON.parse(saved);
      if (filters.q) qInput.value = filters.q;
      if (filters.type) filterType.value = filters.type;
      if (filters.sort) sortSel.value = filters.sort;
      return;
    } catch (e) {}
  }
  
  const params = new URLSearchParams(window.location.search);
  
  const q = params.get("q");
  if (q) qInput.value = q;
  
  const type = params.get("type");
  if (type) filterType.value = type;
  
  const sort = params.get("sort");
  if (sort) sortSel.value = sort;
}

/* --- фильтрация и сортировка --- */
async function filterAndRender() {
  let filtered = ALL.slice();

  // Поиск по названию
  const q = qInput.value.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(r => {
      const a = r.anime || {};
      const names = [
        a.russian || "",
        a.name || "",
        a.english || "",
        a.japanese || ""
      ].join(" ").toLowerCase();
      return names.includes(q);
    });
  }

  // Фильтр по типу
  const typeFilter = filterType.value;
  if (typeFilter) {
    filtered = filtered.filter(r => {
      const anime = r.anime || {};
      return anime.kind && anime.kind.toLowerCase() === typeFilter.toLowerCase();
    });
  }

  const mode = sortSel.value;

  filtered.sort((a, b) => {
    // Сортировка по оценке
    if (mode === "rate_desc") return (b.score || 0) - (a.score || 0);
    if (mode === "rate_asc") return (a.score || 0) - (b.score || 0);

    // Сортировка по дате добавления (из Sanity)
    if (mode === "date") {
      const dateA = a.addedDate ? new Date(a.addedDate).getTime() : 0;
      const dateB = b.addedDate ? new Date(b.addedDate).getTime() : 0;
      if (dateB !== dateA) return dateB - dateA; // новые → старые
      return b.id - a.id; // если даты равны, сортируем по ID
    }
    if (mode === "date_old") {
      const dateA = a.addedDate ? new Date(a.addedDate).getTime() : 0;
      const dateB = b.addedDate ? new Date(b.addedDate).getTime() : 0;
      if (dateA !== dateB) return dateA - dateB; // старые → новые
      return a.id - b.id; // если даты равны, сортируем по ID
    }

    // Сортировка по названию
    const A = (a.anime.russian || a.anime.name || "").toLowerCase();
    const B = (b.anime.russian || b.anime.name || "").toLowerCase();
    if (mode === "name_az") return A.localeCompare(B);
    if (mode === "name_za") return B.localeCompare(A);

    return 0;
  });

  await renderAll(filtered);
  
  updateURL();
  
  sessionStorage.setItem("filters", JSON.stringify({
    q: qInput.value,
    type: filterType.value,
    sort: sortSel.value
  }));
}

/* --- инициализация --- */
async function init(resetFilters = false) {
  initTheme();
  
  if (!resetFilters) {
    loadFilters();
  } else {
    qInput.value = "";
    filterType.value = "";
    sortSel.value = "date";
  }
  
  try {
    reloadBtn.disabled = true;
    ALL = await loadAllAnime();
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
  sessionStorage.removeItem("filters");
  const cacheKey = `sanity_anime_completed`;
  localStorage.removeItem(cacheKey);
  init(true); 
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
document.title = `Библиотека аниме BcA9HuK`;
const titleEl = document.getElementById("page-title");
if (titleEl) {
  titleEl.textContent = `Библиотека аниме BcA9HuK`;
}

/* старт */
init();
