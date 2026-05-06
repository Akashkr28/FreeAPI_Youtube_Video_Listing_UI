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

// ===== DOM REFS =====
const videoGrid    = document.getElementById("video-grid");
const skeletonGrid = document.getElementById("skeleton-grid");
const errorBox     = document.getElementById("error-box");
const pagination   = document.getElementById("pagination");
const prevBtn      = document.getElementById("prev-btn");
const nextBtn      = document.getElementById("next-btn");
const pageInfo     = document.getElementById("page-info");
const statsBar     = document.getElementById("stats-bar");
const statsText    = document.getElementById("stats-text");
const searchInput  = document.getElementById("search-input");
const sortSelect   = document.getElementById("sort-select");

// ===== FETCH ALL VIDEOS =====
async function fetchVideos() {
  showSkeleton();

  try {
    let page = 1;
    let collected = [];
    let hasMore = true;

    while (hasMore && page <= 5) {
      const res = await fetch(`${API_BASE}?page=${page}&limit=20`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();

      // Log first item so you can inspect exact field names in DevTools → Console
      if (page === 1) {
        console.log("=== FIRST VIDEO OBJECT ===");
        console.log(JSON.stringify(json?.data?.data?.[0], null, 2));
      }

      const pageData = json?.data;
      if (!pageData || !Array.isArray(pageData.data) || pageData.data.length === 0) break;

      collected = collected.concat(pageData.data);

      if (!pageData.nextPage || page >= (pageData.totalPages || 1)) {
        hasMore = false;
      } else {
        page++;
      }
    }

    allVideos = collected;
    applyFilters();
    hideSkeleton();

  } catch (err) {
    console.error("Fetch error:", err);
    hideSkeleton();
    showError();
  }
}

// ===== NORMALIZE A VIDEO OBJECT =====
// FreeAPI structure: each element in data.data is:
// { kind: "youtube#videoListResponse", items: { kind: "youtube#video", id: "VIDEO_ID", snippet: {...}, statistics: {...}, contentDetails: {...} } }
function normalize(raw) {
  // Unwrap: the actual video data lives inside raw.items
  const video = raw.items || raw;

  const snippet        = video.snippet        || {};
  const statistics     = video.statistics     || {};
  const contentDetails = video.contentDetails || {};

  // id is a plain string on the items object
  const videoId = (typeof video.id === "string" ? video.id : video.id?.videoId)
               || video.videoId || "";

  const thumbs = snippet.thumbnails || {};
  const thumbUrl = thumbs?.maxres?.url
                || thumbs?.standard?.url
                || thumbs?.high?.url
                || thumbs?.medium?.url
                || thumbs?.default?.url
                || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : "");

  return {
    videoId,
    thumbUrl,
    title:       snippet.title        || "Untitled",
    channel:     snippet.channelTitle || "Unknown Channel",
    publishedAt: snippet.publishedAt  || "",
    viewCount:   parseInt(statistics.viewCount || 0),
    likeCount:   parseInt(statistics.likeCount || 0),
    duration:    contentDetails.duration || "",
  };
}

// ===== APPLY SEARCH + SORT + PAGINATE =====
function applyFilters() {
  const q = searchQuery.toLowerCase();

  filteredVideos = allVideos.filter(v => {
    const n = normalize(v);
    return n.title.toLowerCase().includes(q) || n.channel.toLowerCase().includes(q);
  });

  if (sortMode === "views") {
    filteredVideos.sort((a, b) => normalize(b).viewCount - normalize(a).viewCount);
  } else if (sortMode === "likes") {
    filteredVideos.sort((a, b) => normalize(b).likeCount - normalize(a).likeCount);
  }

  totalPages = Math.max(1, Math.ceil(filteredVideos.length / VIDEOS_PER_PAGE));
  if (currentPage > totalPages) currentPage = 1;

  renderPage();
  updatePagination();
  updateStats();
}

// ===== RENDER CURRENT PAGE =====
function renderPage() {
  videoGrid.innerHTML = "";

  if (filteredVideos.length === 0) {
    videoGrid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:80px 20px;color:#666;">
        <p style="font-size:18px;margin-bottom:8px;">No videos found</p>
        <p style="font-size:13px;">Try a different search term</p>
      </div>`;
    videoGrid.style.display = "grid";
    pagination.style.display = "none";
    return;
  }

  const start = (currentPage - 1) * VIDEOS_PER_PAGE;
  const slice = filteredVideos.slice(start, start + VIDEOS_PER_PAGE);

  slice.forEach(raw => {
    videoGrid.appendChild(buildCard(normalize(raw)));
  });

  videoGrid.style.display = "grid";
  pagination.style.display = filteredVideos.length > VIDEOS_PER_PAGE ? "flex" : "none";

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ===== BUILD VIDEO CARD =====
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
  a.setAttribute("aria-label", v.title);

  a.innerHTML = `
    <div class="thumb-wrap">
      ${v.thumbUrl
        ? `<img src="${escHtml(v.thumbUrl)}" alt="${escHtml(v.title)}" loading="lazy" onerror="this.style.display='none'"/>`
        : `<div class="thumb-placeholder"></div>`
      }
      ${dur ? `<span class="duration-badge">${escHtml(dur)}</span>` : ""}
      <div class="thumb-overlay">
        <div class="play-icon">▶</div>
      </div>
    </div>
    <div class="card-body">
      <p class="card-title">${escHtml(v.title)}</p>
      <div class="card-meta">
        <div class="channel-avatar">${escHtml(initial)}</div>
        <span class="channel-name">${escHtml(v.channel)}</span>
      </div>
      <div class="card-stats">
        <div class="stat-item">
          <span class="icon">👁</span>
          <span class="value">${views}</span>
        </div>
        <div class="stat-item">
          <span class="icon">👍</span>
          <span class="value">${likes}</span>
        </div>
        ${pubDate ? `<div class="stat-item" style="margin-left:auto;">
          <span class="value">${escHtml(pubDate)}</span>
        </div>` : ""}
      </div>
    </div>
  `;

  return a;
}

// ===== PAGINATION =====
function updatePagination() {
  pageInfo.textContent = `Page ${currentPage} / ${totalPages}`;
  prevBtn.disabled = currentPage <= 1;
  nextBtn.disabled = currentPage >= totalPages;
}

function changePage(dir) {
  currentPage = Math.max(1, Math.min(totalPages, currentPage + dir));
  renderPage();
  updatePagination();
}

// ===== STATS =====
function updateStats() {
  statsBar.style.display = "block";
  statsText.innerHTML = `Showing <span>${filteredVideos.length}</span> video${filteredVideos.length !== 1 ? "s" : ""}${searchQuery ? ` for "<span>${escHtml(searchQuery)}</span>"` : ""}`;
}

// ===== SKELETON / ERROR =====
function showSkeleton() {
  skeletonGrid.style.display = "grid";
  videoGrid.style.display = "none";
  errorBox.style.display = "none";
  pagination.style.display = "none";
  statsBar.style.display = "none";
}

function hideSkeleton() {
  skeletonGrid.style.display = "none";
}

function showError() {
  errorBox.style.display = "block";
}

// ===== FORMATTERS =====
function formatCount(n) {
  if (!n || isNaN(n) || n === 0) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + "K";
  return n.toString();
}

function formatDate(dateStr) {
  try {
    const d    = new Date(dateStr);
    const diff = Math.floor((Date.now() - d) / 1000);
    if (diff < 60)       return "Just now";
    if (diff < 3600)     return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400)    return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 2592000)  return `${Math.floor(diff / 86400)}d ago`;
    if (diff < 31536000) return `${Math.floor(diff / 2592000)}mo ago`;
    return `${Math.floor(diff / 31536000)}y ago`;
  } catch { return ""; }
}

function formatDuration(iso) {
  try {
    const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!m) return "";
    const h = parseInt(m[1] || 0);
    const min = parseInt(m[2] || 0);
    const s = parseInt(m[3] || 0);
    if (h > 0) return `${h}:${String(min).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
    return `${min}:${String(s).padStart(2,"0")}`;
  } catch { return ""; }
}

function escHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ===== EVENT LISTENERS =====
let searchTimeout;
searchInput.addEventListener("input", (e) => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    searchQuery = e.target.value.trim();
    currentPage = 1;
    applyFilters();
  }, 300);
});

sortSelect.addEventListener("change", (e) => {
  sortMode = e.target.value;
  currentPage = 1;
  applyFilters();
});

// ===== INIT =====
fetchVideos();