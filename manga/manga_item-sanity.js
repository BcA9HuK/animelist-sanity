const params = new URLSearchParams(location.search);
const mangaId = params.get("id");

// Настройка Sanity
const SANITY_PROJECT_ID = "5zwzqzza";
const SANITY_DATASET = "production";
const SANITY_API_VERSION = "2024-01-01";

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

const themeKey = getThemeKey();
applyTheme(localStorage.getItem(themeKey) === "light" ? "light" : "dark");

/* --- Загрузка манги из Sanity --- */
async function loadMangaFromSanity(id) {
  const query = `*[_type == "manga" && id == "${id}"][0] {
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
  return data;
}

function renderMangaPage(manga) {
  const container = document.getElementById("manga");
  if (!container) return;

  const placeholder = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='600'>
       <rect width='100%' height='100%' fill='#2b2b2b'/>
       <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle'
             font-size='20' fill='#999'>No image</text>
     </svg>`
  )}`;

  const posterUrl = urlForImage(manga.poster) || placeholder;
  const title = manga.name_ru || manga.name_orig || "—";
  const subtitle = manga.name_orig || "";

  const year = manga.year || "—";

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
  const type = typeMap[manga.type] || manga.type || "—";

  const chapters = manga.chapters || "—";

  // Перевод статуса выхода
  const releaseStatusMap = {
    'released': 'Релиз завершён',
    'ongoing': 'Выходит',
    'anons': 'Анонс',
    'paused': 'Приостановлено'
  };
  const releaseStatus = releaseStatusMap[manga.release_status] || manga.release_status || "";

  const myScore = manga.myscore != null ? manga.myscore : "—";
  const score = manga.score != null ? manga.score : "—";

  // Перевод возрастного рейтинга
  const ratingMap = {
    'g': 'G - Для всех',
    'pg': 'PG - Рекомендуется присутствие родителей',
    'pg_13': 'PG-13 - Детям до 13 лет просмотр не желателен',
    'r': 'R - Лицам до 17 лет обязательно присутствие взрослого',
    'r_plus': '16+',
    'rx': '18+ (RX)'
  };
  const ageBadge = manga.rating
    ? `<span class="badge badge-age">${ratingMap[manga.rating] || manga.rating}</span>`
    : "";

  const genresHtml = manga.genres && manga.genres.length > 0
    ? manga.genres.map(g => `<span class="tag">${g}</span>`).join("")
    : "";

  // Перевод статуса чтения
  const statusMap = {
    'completed': 'Прочитано',
    'reading': 'Читаю',
    'planned': 'В планах',
    'on_hold': 'Отложено',
    'dropped': 'Брошено',
    'rereading': 'Перечитываю'
  };

  const statusTags = [];
  if (manga.status) statusTags.push(`<span class="tag">${statusMap[manga.status] || manga.status}</span>`);
  if (manga.date) statusTags.push(`<span class="tag">Дата: ${manga.date}</span>`);
  statusTags.push(`<span class="tag">Оценка BcA9HuK: ${myScore}</span>`);

  const descriptionBlock = manga.description
    ? `<div class="description">${manga.description.replace(/\n/g, '<br>')}</div>`
    : `<div class="description">Описание недоступно.</div>`;

  container.innerHTML = `
    <div class="poster-wrapper">
      <div class="poster">
        <a class="back back-on-poster" href="manga.html">Назад</a>
        <img src="${posterUrl}" alt="${title}">
      </div>
    </div>

    <div class="info">
      <div class="top-actions">
        <a class="back back-in-actions" href="manga.html">← Назад</a>
        ${manga.id_shiki && !manga.id.startsWith('custom') ? `<a class="link" href="https://shikimori.io/mangas/${manga.id_shiki}" target="_blank" rel="noopener">Открыть на Shikimori</a>` : ""}
        ${manga.anime_adaptation ? `<a class="link" href="../anime/anime.html?id=${manga.anime_adaptation}" target="_blank" rel="noopener">Аниме‑адаптация</a>` : ""}
      </div>

      <h1>${title}</h1>
      ${subtitle ? `<div class="subtitle">${subtitle}</div>` : ''}

      <div>
        <span class="badge">⭐ ${score}</span>
        <span class="badge">${type}</span>
        <span class="badge">${chapters} гл.</span>
        <span class="badge">${year}</span>
        ${releaseStatus ? `<span class="badge">${releaseStatus}</span>` : ""}
        ${ageBadge}
      </div>

      ${statusTags.length ? `<h3>Статус</h3><div class="tags">${statusTags.join("")}</div>` : ""}

      ${genresHtml ? `<h3>Жанры</h3><div class="tags">${genresHtml}</div>` : ""}

      ${descriptionBlock}
    </div>
  `;
}


async function initMangaItem() {
  const container = document.getElementById("manga");
  if (!container) return;

  if (!mangaId) {
    container.textContent = "Некорректный параметр в ссылке.";
    return;
  }

  try {
    container.textContent = "Загружаю мангу...";
    const manga = await loadMangaFromSanity(mangaId);
    
    if (!manga) {
      container.innerHTML = `
        <div class="info">
          <h1>Манга не найдена</h1>
          <a class="back" href="manga.html">← Назад к списку</a>
        </div>
      `;
      return;
    }
    
    renderMangaPage(manga);
  } catch (e) {
    console.error(e);
    container.innerHTML = `
      <div class="info">
        <h1>Ошибка загрузки</h1>
        <p>${e.message}</p>
        <a class="back" href="manga.html">← Назад к списку</a>
      </div>
    `;
  }
}

document.title = `Манга — BcA9HuK`;

initMangaItem();
