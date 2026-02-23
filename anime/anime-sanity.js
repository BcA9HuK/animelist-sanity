const params = new URLSearchParams(location.search);
const id = params.get("id");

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

/* --- Загрузка аниме из Sanity --- */
async function loadAnimeFromSanity(animeId) {
  const query = `*[_type == "anime" && id == "${animeId}"][0] {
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
    description,
    aired_on,
    released_on,
    airing_status,
    rewatches,
    watchDates,
    voiceover,
    watchedWith,
    ongoing,
    trailers
  }`;
  
  const data = await sanityClient.fetch(query);
  return data;
}

/* --- Загрузка аниме --- */
async function loadAnime() {
  try {
    const anime = await loadAnimeFromSanity(id);
    
    if (!anime) {
      document.getElementById("anime").innerHTML = `
        <div class="info">
          <h1>Аниме не найдено</h1>
          <a class="back" href="../index.html">← Назад к списку</a>
        </div>
      `;
      return;
    }

    const posterUrl = urlForImage(anime.poster) || '/placeholder.svg';
    const userScore = anime.myscore || "—";
    const year = anime.year || "—";
    const type = anime.type ? anime.type.toUpperCase() : "—";
    const description = anime.description || "";

    // Кастомные блоки (из дополнительных полей Sanity)
    let customBlocks = "";
    const tags = [];
    
    if (anime.rewatches) tags.push(`<span class="tag">Смотрел ${anime.rewatches} раз(а)</span>`);
    if (anime.watchDates && anime.watchDates.length > 0) {
      tags.push(`<span class="tag">Дата: ${anime.watchDates.join(', ')}</span>`);
    }
    if (anime.voiceover && anime.voiceover.length > 0) {
      tags.push(`<span class="tag">Озвучка: ${anime.voiceover.join(', ')}</span>`);
    }
    if (anime.watchedWith) tags.push(`<span class="tag zakom">${anime.watchedWith}</span>`);
    if (anime.ongoing) tags.push(`<span class="tag ongoing">В онгоинге</span>`);
    
    if (tags.length) {
      customBlocks = `
        <h3>Мои заметки</h3>
        <div class="tags">${tags.join("")}</div>
      `;
    }

    // Жанры
    const genres = anime.genres && anime.genres.length > 0
      ? anime.genres.map(g => `<span class="tag">${g}</span>`).join("")
      : "";

    // Студия
    const studios = anime.studio
      ? `<span class="tag studio">${anime.studio}</span>`
      : "";

    // Трейлеры (если есть в Sanity) - в Sanity это просто массив URL
    let videosHtml = "";
    if (anime.trailers && anime.trailers.length > 0) {
      videosHtml = anime.trailers
        .filter(url => url)
        .map((url, index) => {
          const name = `Трейлер ${index + 1}`;
          const ytId = getYouTubeId(url);
          if (ytId) {
            const thumbnailUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
            return `<button class="video-button" data-video-id="${ytId}" data-video-name="${name}" data-video-url="${url}">
              <div class="video-thumbnail">
                <img src="${thumbnailUrl}" alt="${name}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div class="video-thumbnail-fallback" style="display: none;">
                  <div class="video-play-icon">▶</div>
                </div>
                <div class="video-play-icon">▶</div>
              </div>
              <div class="video-button-title">${name}</div>
            </button>`;
          } else {
            return `<a href="${url}" target="_blank" class="video-link">${name}</a>`;
          }
        })
        .join("");
    }

    document.getElementById("anime").innerHTML = `
      <div class="poster-wrapper">
        <div class="poster">
          <a class="back back-on-poster" href="../index.html">Назад</a>
          <img src="${posterUrl}" alt="${anime.name_ru}">
        </div>
      </div>

      <div class="info">
        <div class="top-actions">
          <a class="back back-in-actions" href="../index.html">← Назад</a>
          ${anime.id && !anime.id.startsWith('custom') ? `<a class="link" href="https://shikimori.io/animes/${anime.id}" target="_blank" rel="noopener">
            Открыть на Shikimori
          </a>` : ''}
        </div>

        <h1>${anime.name_ru || anime.name_en}</h1>
        ${anime.name_en ? `<div class="subtitle">${anime.name_en}</div>` : ''}

        <div>
          <span class="badge">⭐ ${anime.score || '—'}</span>
          <span class="badge">Оценка BcA9HuK: ${userScore}</span>
          <span class="badge">${type}</span>
          <span class="badge">${year}</span>
          <span class="badge">${anime.episodes || '—'} эп.</span>
        </div>

        ${customBlocks}

        ${genres ? `<h3>Жанры</h3><div class="tags">${genres}</div>` : ''}

        ${studios ? `<h3>Студии</h3><div class="tags">${studios}</div>` : ''}

        ${description ? `<div class="description">${description}</div>` : ''}

        ${videosHtml ? `<h3>Трейлеры</h3><div class="videos">${videosHtml}</div>` : ''}
      </div>

      <!-- Модальное окно для видео -->
      <div id="video-modal" class="video-modal" style="display: none;">
        <div class="video-modal-overlay"></div>
        <div class="video-modal-content">
          <button class="video-modal-close">×</button>
          <div class="video-modal-title"></div>
          <div class="video-modal-player"></div>
        </div>
      </div>
    `;

    // Обработчики для модального окна
    setupVideoModal();

  } catch (error) {
    console.error('Ошибка загрузки аниме:', error);
    document.getElementById("anime").innerHTML = `
      <div class="info">
        <h1>Ошибка загрузки</h1>
        <p>${error.message}</p>
        <a class="back" href="../index.html">← Назад к списку</a>
      </div>
    `;
  }
}

/* --- YouTube ID --- */
function getYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/v\/([^&\n?#]+)/
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

/* --- Модальное окно для видео --- */
function setupVideoModal() {
  const modal = document.getElementById("video-modal");
  if (!modal) return;

  const modalTitle = modal.querySelector(".video-modal-title");
  const modalPlayer = modal.querySelector(".video-modal-player");
  const modalClose = modal.querySelector(".video-modal-close");
  const modalOverlay = modal.querySelector(".video-modal-overlay");

  function openVideoModal(ytId, name) {
    modalTitle.textContent = name;
    modalPlayer.innerHTML = `<iframe 
      src="https://www.youtube.com/embed/${ytId}?autoplay=1" 
      frameborder="0" 
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
      allowfullscreen>
    </iframe>`;
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  }

  function closeVideoModal() {
    modal.style.display = "none";
    modalPlayer.innerHTML = "";
    document.body.style.overflow = "";
  }

  modalClose.addEventListener("click", closeVideoModal);
  modalOverlay.addEventListener("click", closeVideoModal);

  document.querySelectorAll(".video-button").forEach(btn => {
    btn.addEventListener("click", () => {
      const ytId = btn.dataset.videoId;
      const name = btn.dataset.videoName;
      if (ytId) {
        openVideoModal(ytId, name);
      }
    });
  });

  if (window.__animeEscHandler) {
    document.removeEventListener("keydown", window.__animeEscHandler);
  }
  window.__animeEscHandler = (e) => {
    if (e.key === "Escape" && modal.style.display === "flex") {
      closeVideoModal();
    }
  };
  document.addEventListener("keydown", window.__animeEscHandler);
}

loadAnime();
