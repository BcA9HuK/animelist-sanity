const params = new URLSearchParams(location.search);
const movieId = params.get("id");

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

/* --- Загрузка фильма из Sanity --- */
async function loadMovieFromSanity(id) {
  const query = `*[_type == "movie" && id == "${id}"][0] {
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
  return data;
}

function renderMoviesPage(movie) {
  const container = document.getElementById("moves");
  if (!container) return;

  const placeholder = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='600'>
       <rect width='100%' height='100%' fill='#2b2b2b'/>
       <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle'
             font-size='20' fill='#999'>No image</text>
     </svg>`
  )}`;

  const posterUrl = urlForImage(movie.poster) || placeholder;
  const title = movie.name_ru || movie.name_orig || "—";
  const subtitle = movie.name_orig || "";

  const year = movie.year || "—";
  
  // Перевод типов
  const typeMap = {
    'movie': 'Фильм',
    'series': 'Сериал',
    'miniseries': 'Мини-сериал',
    'documentary': 'Документальный',
    'cartoon': 'Мультфильм',
    'dorama': 'Дорама'
  };
  const type = typeMap[movie.type] || movie.type || "—";
  
  const duration = movie.duration || "—";
  const country = movie.country || "";
  const myScore = movie.myscore != null ? movie.myscore : "—";
  const score = movie.score != null ? movie.score.toFixed(2) : "—";
  
  const ageBadge = movie.rating
    ? `<span class="badge badge-age">${movie.rating}</span>`
    : "";
  const countryBadge = country
    ? `<span class="badge">${country}</span>`
    : "";

  const genresHtml = movie.genres && movie.genres.length > 0
    ? movie.genres.map(g => `<span class="tag">${g}</span>`).join("")
    : "";

  // Перевод статуса просмотра
  const statusMap = {
    'completed': 'Просмотрено',
    'watching': 'Смотрю',
    'planned': 'В планах',
    'on_hold': 'Отложено',
    'dropped': 'Брошено'
  };

  const statusTags = [];
  if (movie.status) statusTags.push(`<span class="tag">${statusMap[movie.status] || movie.status}</span>`);
  if (movie.watchDate) statusTags.push(`<span class="tag">Дата: ${movie.watchDate}</span>`);
  if (movie.voiceover) statusTags.push(`<span class="tag">Озвучка: ${movie.voiceover}</span>`);
  statusTags.push(`<span class="tag">Оценка BcA9HuK: ${myScore}</span>`);
  if (movie.note) {
    statusTags.push(`<span class="tag zakom">${movie.note}</span>`);
  }

  const descriptionBlock = movie.description
    ? `<div class="description">${movie.description.replace(/\n/g, '<br>')}</div>`
    : `<div class="description">Описание недоступно.</div>`;

  container.innerHTML = `
    <div class="poster-wrapper">
      <div class="poster">
        <a class="back back-on-poster" href="moves.html">Назад</a>
        <img src="${posterUrl}" alt="${title}" onerror="this.src='${placeholder}'; this.onerror=null;">
      </div>
    </div>

    <div class="info">
      <div class="top-actions">
        <a class="back back-in-actions" href="moves.html">← Назад</a>
      </div>

      <h1>${title}</h1>
      ${subtitle ? `<div class="subtitle">${subtitle}</div>` : ''}

      <div>
        <span class="badge">⭐ ${score}</span>
        <span class="badge">${type}</span>
        <span class="badge">${duration}</span>
        <span class="badge">${year}</span>
        ${countryBadge}
        ${ageBadge}
      </div>

      ${statusTags.length ? `<h3>Статус</h3><div class="tags">${statusTags.join("")}</div>` : ""}

      ${genresHtml ? `<h3>Жанры</h3><div class="tags">${genresHtml}</div>` : ""}

      ${descriptionBlock}
    </div>
  `;
}

async function initMoviesItem() {
  const container = document.getElementById("moves");
  if (!container) return;

  if (!movieId) {
    container.textContent = "Некорректный параметр в ссылке.";
    return;
  }

  try {
    container.textContent = "Загружаю...";
    const movie = await loadMovieFromSanity(movieId);
    
    if (!movie) {
      container.innerHTML = `
        <div class="info">
          <h1>Фильм/сериал не найден</h1>
          <a class="back" href="moves.html">← Назад к списку</a>
        </div>
      `;
      return;
    }
    
    renderMoviesPage(movie);
  } catch (e) {
    console.error(e);
    container.innerHTML = `
      <div class="info">
        <h1>Ошибка загрузки</h1>
        <p>${e.message}</p>
        <a class="back" href="moves.html">← Назад к списку</a>
      </div>
    `;
  }
}

document.title = `Фильм/сериал — BcA9HuK`;

initMoviesItem();
