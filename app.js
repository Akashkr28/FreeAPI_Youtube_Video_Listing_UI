// ===== CONFIG =====
const API_BASE = "https://api.freeapi.app/api/v1/public/youtube/videos";
const VIDEOS_PER_PAGE = 10;

// ===== STATE =====
let allVideos = [];
let filteredVideos = [];
let currentPage = 1;
let totalPages = 1;
let searchQuery = "";
let sortMode = "default";
let viewMode = "grid"; // "grid" | "list"

// ===== DOM REFS =====
const videoGrid    = document.getElementById("video-grid");
const skeletonGrid = document.getElementById("skeleton-grid");
const errorBox     = document.getElementById("error-box");
const pagination   = document.getElementById("pagination");
const pageDots     = document.getElementById("page-dots");
const prevBtn      = document.getElementById("prev-btn");
const nextBtn      = document.getElementById("next-btn");
const statsBar     = document.getElementById("stats-bar");
const statsText    = document.getElementById("stats-text");
const searchInput  = document.getElementById("search-input");

// ===== FETCH =====
async function fetchVideos() {
  showSkeleton();
  try {
    let page = 1, collected = [], hasMore = true;
    while (hasMore && page <= 5) {
      const res = await fetch(`${API_BASE}?page=${page}&limit=20`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const pageData = json?.data;
      if (!pageData || !Array.isArray(pageData.data) || !pageData.data.length) break;
      collected = collected.concat(pageData.data);
      if (!pageData.nextPage || page >= (pageData.totalPages || 1)) hasMore = false;
      else page++;
    }
    allVideos = collected;
    applyFilters();
    hideSkeleton();
  } catch (err) {
    console.error(err);
    hideSkeleton();
    showError();
  }
}

// ===== NORMALIZE =====
function normalize(raw) {
  const video          = raw.items || raw;
  const snippet        = video.snippet        || {};
  const statistics     = video.statistics     || {};
  const contentDetails = video.contentDetails || {};
  const videoId = (typeof video.id === "string" ? video.id : video.id?.videoId) || video.videoId || "";
  const thumbs  = snippet.thumbnails || {};
  const thumbUrl = thumbs?.maxres?.url || thumbs?.standard?.url || thumbs?.high?.url
                || thumbs?.medium?.url || thumbs?.default?.url
                || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : "");
  return {
    videoId, thumbUrl,
    title:       snippet.title        || "Untitled",
    channel:     snippet.channelTitle || "Unknown Channel",
    publishedAt: snippet.publishedAt  || "",
    viewCount:   parseInt(statistics.viewCount || 0),
    likeCount:   parseInt(statistics.likeCount || 0),
    duration:    contentDetails.duration || "",
  };
}

// ===== FILTERS =====
function applyFilters() {
  const q = searchQuery.toLowerCase();
  filteredVideos = allVideos.filter(v => {
    const n = normalize(v);
    return n.title.toLowerCase().includes(q) || n.channel.toLowerCase().includes(q);
  });
  if (sortMode === "views") filteredVideos.sort((a,b) => normalize(b).viewCount - normalize(a).viewCount);
  else if (sortMode === "likes") filteredVideos.sort((a,b) => normalize(b).likeCount - normalize(a).likeCount);
  totalPages = Math.max(1, Math.ceil(filteredVideos.length / VIDEOS_PER_PAGE));
  if (currentPage > totalPages) currentPage = 1;
  renderPage();
  updatePagination();
  updateStats();
}

// ===== RENDER =====
function renderPage() {
  videoGrid.innerHTML = "";

  if (filteredVideos.length === 0) {
    videoGrid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🎬</div>
        <p class="empty-title">No videos found</p>
        <p class="empty-sub">Try a different search term or filter</p>
      </div>`;
    videoGrid.style.display = "grid";
    pagination.style.display = "none";
    return;
  }

  const start = (currentPage - 1) * VIDEOS_PER_PAGE;
  filteredVideos.slice(start, start + VIDEOS_PER_PAGE).forEach(raw => {
    videoGrid.appendChild(buildCard(normalize(raw)));
  });

  videoGrid.style.display = "grid";
  pagination.style.display = filteredVideos.length > VIDEOS_PER_PAGE ? "flex" : "none";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ===== BUILD CARD =====
function buildCard(v) {
  const views   = formatCount(v.viewCount);
  const likes   = formatCount(v.likeCount);
  const pubDate = v.publishedAt ? formatDate(v.publishedAt) : "";
  const dur     = v.duration ? formatDuration(v.duration) : "";
  const ytLink  = v.videoId ? `https://www.youtube.com/watch?v=${v.videoId}` : "#";
  const initial = v.channel.charAt(0).toUpperCase();

  const a = document.createElement("a");
  a.className = "video-card";
  a.href = ytLink;
  a.target = "_blank";
  a.rel = "noopener noreferrer";

  a.innerHTML = `
    <div class="thumb-wrap">
      ${v.thumbUrl
        ? `<img src="${esc(v.thumbUrl)}" alt="${esc(v.title)}" loading="lazy" onerror="this.style.display='none'"/>`
        : `<div class="thumb-placeholder"></div>`}
      ${dur ? `<span class="duration-badge">${esc(dur)}</span>` : ""}
      <div class="thumb-overlay">
        <div class="play-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        </div>
      </div>
    </div>
    <div class="card-body">
      <p class="card-title">${esc(v.title)}</p>
      <div class="card-meta">
        <div class="channel-avatar">${esc(initial)}</div>
        <span class="channel-name">${esc(v.channel)}</span>
      </div>
      <div class="card-stats">
        <div class="stat-item">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          <span>${views}</span>
        </div>
        <div class="stat-item">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>
          <span>${likes}</span>
        </div>
        ${pubDate ? `<span class="stat-date">${esc(pubDate)}</span>` : ""}
      </div>
    </div>
  `;
  return a;
}

// ===== PAGINATION =====
function updatePagination() {
  prevBtn.disabled = currentPage <= 1;
  nextBtn.disabled = currentPage >= totalPages;

  // Render dots (max 7 shown)
  pageDots.innerHTML = "";
  const maxDots = 7;
  let start = Math.max(1, currentPage - 3);
  let end   = Math.min(totalPages, start + maxDots - 1);
  if (end - start < maxDots - 1) start = Math.max(1, end - maxDots + 1);

  for (let i = start; i <= end; i++) {
    const dot = document.createElement("button");
    dot.className = "page-dot" + (i === currentPage ? " active" : "");
    dot.title = `Page ${i}`;
    dot.onclick = () => goToPage(i);
    pageDots.appendChild(dot);
  }
}

function goToPage(p) {
  currentPage = p;
  renderPage();
  updatePagination();
}

function changePage(dir) {
  goToPage(Math.max(1, Math.min(totalPages, currentPage + dir)));
}

// ===== STATS =====
function updateStats() {
  statsBar.style.opacity = "1";
  statsText.innerHTML = `<span>${filteredVideos.length}</span> video${filteredVideos.length !== 1 ? "s" : ""}`;
}

// ===== SKELETON / ERROR =====
function showSkeleton() {
  skeletonGrid.style.display = "grid";
  videoGrid.style.display = "none";
  errorBox.style.display = "none";
  pagination.style.display = "none";
  statsBar.style.opacity = "0";
}
function hideSkeleton() { skeletonGrid.style.display = "none"; }
function showError() { errorBox.style.display = "block"; }

// ===== FORMATTERS =====
function formatCount(n) {
  if (!n || isNaN(n) || n === 0) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}
function formatDate(s) {
  try {
    const diff = Math.floor((Date.now() - new Date(s)) / 1000);
    if (diff < 3600)     return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400)    return `${Math.floor(diff/3600)}h ago`;
    if (diff < 2592000)  return `${Math.floor(diff/86400)}d ago`;
    if (diff < 31536000) return `${Math.floor(diff/2592000)}mo ago`;
    return `${Math.floor(diff/31536000)}y ago`;
  } catch { return ""; }
}
function formatDuration(iso) {
  try {
    const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!m) return "";
    const h = +m[1]||0, min = +m[2]||0, s = +m[3]||0;
    return h ? `${h}:${pad(min)}:${pad(s)}` : `${min}:${pad(s)}`;
  } catch { return ""; }
}
function pad(n) { return String(n).padStart(2,"0"); }
function esc(str) {
  if (!str) return "";
  return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

// ===== SORT PILLS (sidebar + mobile) =====
function setSortMode(mode) {
  sortMode = mode;
  currentPage = 1;
  document.querySelectorAll(".pill, .mpill").forEach(el => {
    el.classList.toggle("active", el.dataset.sort === mode);
  });
  applyFilters();
}

document.querySelectorAll(".pill, .mpill").forEach(btn => {
  btn.addEventListener("click", () => setSortMode(btn.dataset.sort));
});

// ===== VIEW TOGGLE =====
document.getElementById("view-grid").addEventListener("click", () => {
  viewMode = "grid";
  videoGrid.classList.remove("list-view");
  document.getElementById("view-grid").classList.add("active");
  document.getElementById("view-list").classList.remove("active");
});
document.getElementById("view-list").addEventListener("click", () => {
  viewMode = "list";
  videoGrid.classList.add("list-view");
  document.getElementById("view-list").classList.add("active");
  document.getElementById("view-grid").classList.remove("active");
});

// ===== THEME TOGGLE =====
const themeToggle = document.getElementById("theme-toggle");
themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("light");
  const isLight = document.body.classList.contains("light");
  themeToggle.querySelector("span").textContent = isLight ? "Dark mode" : "Light mode";
});

// ===== SIDEBAR TOGGLE (mobile) =====
const sidebar = document.getElementById("sidebar");
document.getElementById("menu-btn").addEventListener("click", () => {
  sidebar.classList.toggle("open");
});
document.addEventListener("click", (e) => {
  if (sidebar.classList.contains("open") && !sidebar.contains(e.target) && !document.getElementById("menu-btn").contains(e.target)) {
    sidebar.classList.remove("open");
  }
});

// ===== SEARCH =====
let searchTimeout;
searchInput.addEventListener("input", (e) => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    searchQuery = e.target.value.trim();
    currentPage = 1;
    applyFilters();
  }, 300);
});

// Cmd+K focuses search
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "k") {
    e.preventDefault();
    searchInput.focus();
  }
});

// ===== INIT =====
fetchVideos();