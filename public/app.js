/* =========================================
   DokPub — Dashboard Application Logic
   ========================================= */

const API_BASE = window.location.origin;

// ── State ──
let currentView = 'dashboard';
let postsPage = 1;
let deleteTargetId = null;
let currentPosts = [];
let authToken = localStorage.getItem('dokpub_token');

// ── DOM References ──
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menu-toggle');
const refreshBtn = document.getElementById('refresh-btn');
const exportPdfBtn = document.getElementById('export-pdf-btn');
const pageTitle = document.getElementById('page-title');
const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const loginUsername = document.getElementById('login-username');
const loginPassword = document.getElementById('login-password');
const loginError = document.getElementById('login-error');

// Nav items
const navDashboard = document.getElementById('nav-dashboard');
const navPosts = document.getElementById('nav-posts');
const navSettings = document.getElementById('nav-settings');
const logoutBtn = document.getElementById('logout-btn');

// Views
const viewDashboard = document.getElementById('view-dashboard');
const viewPosts = document.getElementById('view-posts');
const viewSettings = document.getElementById('view-settings');

// Settings
const settingsForm = document.getElementById('settings-form');
const settingsUsername = document.getElementById('settings-username');
const settingsPassword = document.getElementById('settings-password');
const settingsStatus = document.getElementById('settings-status');

// Dashboard Elements
const statTotal = document.getElementById('stat-total');
const statMonth = document.getElementById('stat-month');
const statChannels = document.getElementById('stat-channels');
const channelBars = document.getElementById('channel-bars');
const recentList = document.getElementById('recent-list');

// Posts Elements
// Posts Elements
const searchInput = document.getElementById('search-input');
const channelFilter = document.getElementById('channel-filter');
const monthFilter = document.getElementById('month-filter');
const postsGrid = document.getElementById('posts-grid');
const pagination = document.getElementById('pagination');

// Modals
const imageModal = document.getElementById('image-modal');
const modalImage = document.getElementById('modal-image');
const modalClose = document.getElementById('modal-close');
const deleteModal = document.getElementById('delete-modal');
const deleteCancel = document.getElementById('delete-cancel');
const deleteConfirm = document.getElementById('delete-confirm');

// Edit Modal
const editModal = document.getElementById('edit-modal');
const editForm = document.getElementById('edit-form');
const editCloseModal = document.getElementById('edit-close-modal');
const editCancel = document.getElementById('edit-cancel');
const editError = document.getElementById('edit-error');
const editId = document.getElementById('edit-id');
const editTopic = document.getElementById('edit-topic');
const editChannel = document.getElementById('edit-channel');
const editDate = document.getElementById('edit-date');
const editScreenshot = document.getElementById('edit-screenshot');
const editSaveBtn = document.getElementById('edit-save-btn');

// ── Authentication ──
function checkAuth() {
  if (!authToken) {
    loginOverlay.classList.remove('hidden');
    return false;
  }
  loginOverlay.classList.add('hidden');
  return true;
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');
  const btn = document.getElementById('login-btn');
  btn.disabled = true;
  btn.textContent = 'Logging in...';

  try {
    const res = await fetch(`${API_BASE}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        username: loginUsername.value, 
        password: loginPassword.value 
      }),
    });

    const data = await res.json();
    if (res.ok && data.success) {
      authToken = data.token;
      localStorage.setItem('dokpub_token', authToken);
      loginOverlay.classList.add('hidden');
      loadDashboard();
      settingsUsername.value = loginUsername.value;
    } else {
      loginError.textContent = data.error || 'Invalid username or password';
      loginError.classList.remove('hidden');
    }
  } catch (err) {
    loginError.textContent = 'Connection error. Check your API URL.';
    loginError.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Login';
  }
});

function logout() {
  localStorage.removeItem('dokpub_token');
  authToken = null;
  window.location.reload();
}

logoutBtn.addEventListener('click', logout);

// ── Settings Logic ──
settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  settingsStatus.classList.add('hidden');
  const btn = document.getElementById('save-settings-btn');
  btn.disabled = true;
  const originalText = btn.innerHTML;
  btn.innerHTML = '<span>Updating...</span>';

  try {
    const res = await fetch(`${API_BASE}/api/user/update`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ 
        username: settingsUsername.value, 
        password: settingsPassword.value 
      }),
    });

    const data = await res.json();
    if (res.ok && data.success) {
      settingsStatus.textContent = '✓ Credentials updated successfully! Logging out...';
      settingsStatus.className = 'status-text success';
      settingsStatus.classList.remove('hidden');
      setTimeout(logout, 2000);
    } else {
      settingsStatus.textContent = data.error || 'Failed to update credentials';
      settingsStatus.className = 'status-text error';
      settingsStatus.classList.remove('hidden');
    }
  } catch (err) {
    settingsStatus.textContent = 'Network error. Please try again.';
    settingsStatus.className = 'status-text error';
    settingsStatus.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalText;
  }
});

// ── Utilities ──
async function getBase64ImageFromUrl(imageUrl) {
  try {
    const res = await fetch(imageUrl);
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    return null;
  }
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function timeAgo(dateStr) {
  const now = new Date();
  const d = new Date(dateStr);
  const diff = Math.floor((now - d) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return formatDate(dateStr);
}

async function apiGet(path) {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    
    if (res.status === 401) {
      logout();
      throw new Error('Session expired');
    }

    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `API error: ${res.status}`);
      return data;
    } else {
      const text = await res.text();
      if (!res.ok) throw new Error(`Server error (${res.status}): ${text.substring(0, 50)}`);
      throw new Error('Unexpected response format from server');
    }
  } catch (err) {
    console.error(`apiGet failed for ${path}:`, err);
    throw err;
  }
}

async function apiDelete(path) {
  try {
    const res = await fetch(`${API_BASE}${path}`, { 
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });

    if (res.status === 401) {
      logout();
      throw new Error('Session expired');
    }

    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `API error: ${res.status}`);
      return data;
    } else {
      const text = await res.text();
      if (!res.ok) throw new Error(`Server error (${res.status}): ${text.substring(0, 50)}`);
      throw new Error('Unexpected response format from server');
    }
  } catch (err) {
    console.error(`apiDelete failed for ${path}:`, err);
    throw err;
  }
}

async function apiPost(path, bodyStr) {
  try {
    const res = await fetch(`${API_BASE}${path}`, { 
      method: 'POST',
      headers: { 
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json' 
      },
      body: bodyStr
    });

    if (res.status === 401) {
      logout();
      throw new Error('Session expired');
    }

    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `API error: ${res.status}`);
      return data;
    } else {
      const text = await res.text();
      if (!res.ok) throw new Error(`Server error (${res.status}): ${text.substring(0, 50)}`);
      throw new Error('Unexpected response format from server');
    }
  } catch (err) {
    console.error(`apiPost failed for ${path}:`, err);
    throw err;
  }
}

// ── Navigation ──
function switchView(view) {
  if (!checkAuth()) return;
  currentView = view;

  // Update nav
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.remove('active'));
  const activeNavItem = document.querySelector(`.nav-item[data-view="${view}"]`);
  if (activeNavItem) activeNavItem.classList.add('active');

  // Update views
  viewDashboard.classList.toggle('active', view === 'dashboard');
  viewPosts.classList.toggle('active', view === 'posts');
  viewSettings.classList.toggle('active', view === 'settings');

  // Update title
  const titles = { dashboard: 'Dashboard', posts: 'All Posts', settings: 'Settings' };
  pageTitle.textContent = titles[view] || 'Dashboard';

  // Close mobile sidebar
  sidebar.classList.remove('open');

  // Topbar actions
  if (exportPdfBtn) {
    exportPdfBtn.style.display = view === 'posts' ? 'inline-flex' : 'none';
  }

  // Load data
  if (view === 'dashboard') loadDashboard();
  if (view === 'posts') loadPosts();
}

navDashboard.addEventListener('click', (e) => {
  e.preventDefault();
  switchView('dashboard');
});
navPosts.addEventListener('click', (e) => {
  e.preventDefault();
  switchView('posts');
});
navSettings.addEventListener('click', (e) => {
  e.preventDefault();
  switchView('settings');
});
menuToggle.addEventListener('click', () => sidebar.classList.toggle('open'));
refreshBtn.addEventListener('click', () => switchView(currentView));

// ── Dashboard ──
async function loadDashboard() {
  try {
    const res = await apiGet('/api/stats');
    const { totalPosts, thisMonth, channelCounts, recentPosts } = res.data;

    // Stats
    animateValue(statTotal, totalPosts);
    animateValue(statMonth, thisMonth);
    animateValue(statChannels, channelCounts.length);

    // Channel bars
    renderChannelBars(channelCounts, totalPosts);

    // Recent posts
    renderRecentList(recentPosts);
  } catch (err) {
    console.error('Dashboard error:', err);
    channelBars.innerHTML = '<div class="empty-state">Failed to load data. Click refresh to retry.</div>';
    recentList.innerHTML = '';
  }
}

function animateValue(el, target) {
  const start = parseInt(el.textContent) || 0;
  if (start === target) {
    el.textContent = target;
    return;
  }
  const duration = 600;
  const startTime = performance.now();

  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(start + (target - start) * eased);
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

function renderChannelBars(channels, total) {
  if (!channels.length) {
    channelBars.innerHTML = '<div class="empty-state">No data yet. Start capturing posts with the extension!</div>';
    return;
  }

  const max = Math.max(...channels.map((c) => parseInt(c.count)));

  channelBars.innerHTML = channels
    .map((ch) => {
      const pct = total > 0 ? Math.max((parseInt(ch.count) / max) * 100, 8) : 0;
      const name = CHANNEL_NAMES[ch.channel] || ch.channel;
      return `
      <div class="channel-bar-row">
        <span class="channel-bar-label">${name}</span>
        <div class="channel-bar-track">
          <div class="channel-bar-fill" data-channel="${ch.channel}" style="width: ${pct}%">${ch.count}</div>
        </div>
      </div>`;
    })
    .join('');
}

function renderRecentList(posts) {
  if (!posts.length) {
    recentList.innerHTML = '<div class="empty-state">No posts yet.</div>';
    return;
  }

  recentList.innerHTML = posts
    .map(
      (p) => `
    <div class="recent-item">
      <span class="recent-channel-dot" data-channel="${p.channel}"></span>
      <div class="recent-info">
        <div class="recent-topic">${p.topic || 'Untitled'}</div>
        <div class="recent-url">${p.url}</div>
      </div>
      <span class="recent-date">${timeAgo(p.created_at)}</span>
    </div>`
    )
    .join('');
}

// ── Posts ──
let searchTimeout;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    postsPage = 1;
    loadPosts();
  }, 400);
});

channelFilter.addEventListener('change', () => {
  postsPage = 1;
  loadPosts();
});

monthFilter.addEventListener('change', () => {
  postsPage = 1;
  loadPosts();
});

async function loadPosts() {
  postsGrid.innerHTML = '<div class="spinner"></div>';

  try {
    const params = new URLSearchParams();
    params.set('page', postsPage);
    params.set('limit', '12');
    if (channelFilter.value) params.set('channel', channelFilter.value);
    if (monthFilter.value) params.set('month', monthFilter.value);
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());

    const res = await apiGet(`/api/list?${params}`);
    currentPosts = res.data || [];
    renderPosts(currentPosts);
    renderPagination(res.pagination);
  } catch (err) {
    console.error('Posts error:', err);
    postsGrid.innerHTML = '<div class="empty-state">Failed to load posts. Click refresh to retry.</div>';
  }
}

function renderPosts(posts) {
  if (!posts.length) {
    postsGrid.innerHTML = '<div class="empty-state">No posts found.</div>';
    return;
  }

  postsGrid.innerHTML = posts
    .map(
      (p) => `
    <div class="post-card" data-id="${p.id}">
      ${
        p.image_url
          ? `<img class="post-thumb" src="${p.image_url}" alt="Screenshot" loading="lazy" onclick="openImageModal('${p.image_url}')">`
          : '<div class="post-thumb-placeholder">No Screenshot</div>'
      }
      <div class="post-body">
        <span class="post-channel-badge" data-channel="${p.channel}">${CHANNEL_NAMES[p.channel] || p.channel}</span>
        <div class="post-topic">${p.topic || 'Untitled'}</div>
        <a href="${p.url}" target="_blank" rel="noopener" class="post-url">${p.url}</a>
      </div>
      <div class="post-footer">
        <span class="post-date">${formatDate(p.post_date || p.created_at)}</span>
        <div style="display:flex; gap: 6px;">
          <button class="post-delete-btn" onclick="openEditModal(${p.id})" title="Edit">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button class="post-delete-btn" onclick="confirmDelete(${p.id})" title="Delete">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </div>
    </div>`
    )
    .join('');
}

function renderPagination(pag) {
  if (pag.totalPages <= 1) {
    pagination.innerHTML = '';
    return;
  }

  let html = '';
  html += `<button ${pag.page <= 1 ? 'disabled' : ''} onclick="goToPage(${pag.page - 1})">← Prev</button>`;

  for (let i = 1; i <= pag.totalPages; i++) {
    if (pag.totalPages > 7) {
      if (i === 1 || i === pag.totalPages || (i >= pag.page - 1 && i <= pag.page + 1)) {
        html += `<button class="${i === pag.page ? 'active' : ''}" onclick="goToPage(${i})">${i}</button>`;
      } else if (i === pag.page - 2 || i === pag.page + 2) {
        html += `<button disabled>…</button>`;
      }
    } else {
      html += `<button class="${i === pag.page ? 'active' : ''}" onclick="goToPage(${i})">${i}</button>`;
    }
  }

  html += `<button ${pag.page >= pag.totalPages ? 'disabled' : ''} onclick="goToPage(${pag.page + 1})">Next →</button>`;
  pagination.innerHTML = html;
}

function goToPage(page) {
  postsPage = page;
  loadPosts();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Image Modal ──
function openImageModal(url) {
  modalImage.src = url;
  imageModal.classList.add('open');
}

modalClose.addEventListener('click', () => imageModal.classList.remove('open'));
imageModal.addEventListener('click', (e) => {
  if (e.target === imageModal) imageModal.classList.remove('open');
});

// ── Export PDF ──
if (exportPdfBtn) {
  exportPdfBtn.addEventListener('click', async () => {
    if (!monthFilter || !monthFilter.value) {
      alert('Please select a month and year first to export.');
      return;
    }
    
    const btnOriginalContent = exportPdfBtn.innerHTML;
    exportPdfBtn.innerHTML = '<div class="spinner" style="width: 18px; height: 18px; border-width: 2px;"></div>';
    exportPdfBtn.disabled = true;
    
    try {
      const params = new URLSearchParams();
      params.set('month', monthFilter.value);
      params.set('limit', '1000');
      if (channelFilter && channelFilter.value) params.set('channel', channelFilter.value);
      if (searchInput && searchInput.value.trim()) params.set('search', searchInput.value.trim());

      const res = await apiGet(`/api/list?${params}`);
      const posts = res.data;
      
      if (!posts || !posts.length) {
        alert('No posts found for the selected month to export.');
        exportPdfBtn.innerHTML = btnOriginalContent;
        exportPdfBtn.disabled = false;
        return;
      }

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('l', 'mm', 'a4');
      
      const [year, monthStr] = monthFilter.value.split('-');
      const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
      const monthName = monthNames[parseInt(monthStr, 10) - 1];
      
      const title = `Daftar Pemutakhiran Data dan Informasi Kanal Digital BPS Kabupaten Bungo ${monthName} ${year}`;
      
      // Sort posts chronologically by post_date (or created_at)
      posts.sort((a, b) => {
        const dateA = new Date(a.post_date || a.created_at);
        const dateB = new Date(b.post_date || b.created_at);
        return dateA - dateB;
      });
      
      for (let i = 0; i < posts.length; i += 2) {
        if (i > 0) doc.addPage();
        
        if (i === 0) {
          doc.setFontSize(14);
          doc.setFont("helvetica", "bold");
          const splitTitle = doc.splitTextToSize(title, 260);
          doc.text(splitTitle, 148.5, 15, { align: 'center' });
        }
        
        const chunk = posts.slice(i, i + 2);
        const tableData = [];
        
        for (let j = 0; j < chunk.length; j++) {
          const p = chunk[j];
          if (p.image_url) {
            p.imgBase64 = await getBase64ImageFromUrl(p.image_url);
          }
          
          tableData.push([
            (i + j + 1).toString(),
            formatDate(p.post_date || p.created_at),
            p.topic || '-',
            CHANNEL_NAMES[p.channel] || p.channel,
            p.url,
            ''
          ]);
        }
        
        doc.autoTable({
          startY: i === 0 ? 25 : 20,
          head: [['No', 'Tanggal', 'Topik', 'Kanal Digital', 'Link Konten (url)', 'Screenshoot']],
          body: tableData,
          theme: 'grid',
          styles: { fontSize: 9, cellPadding: 3, valign: 'middle', overflow: 'linebreak' },
          columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 25 },
            2: { cellWidth: 50 },
            3: { cellWidth: 30 },
            4: { cellWidth: 50 },
            5: { cellWidth: 104, minCellHeight: 75 }
          },
          didDrawCell: function (data) {
            if (data.column.index === 5 && data.cell.section === 'body') {
               const p = chunk[data.row.index];
               if (p && p.imgBase64) {
                 try {
                   const imgProps = doc.getImageProperties(p.imgBase64);
                   const cellW = data.cell.width - 4;
                   const cellH = data.cell.height - 4;
                   
                   const ratio = Math.min(cellW / imgProps.width, cellH / imgProps.height);
                   const drawW = imgProps.width * ratio;
                   const drawH = imgProps.height * ratio;
                   
                   const drawX = data.cell.x + 2 + (cellW - drawW) / 2;
                   const drawY = data.cell.y + 2 + (cellH - drawH) / 2;
                   
                   doc.addImage(p.imgBase64, 'JPEG', drawX, drawY, drawW, drawH);
                 } catch(e) {}
               } else {
                 doc.text("No Image", data.cell.x + 5, data.cell.y + 10);
               }
            }
          }
        });
      }
      
      doc.save(`Dokumentasi_BPS_Bungo_${monthName}_${year}.pdf`);
    } catch (err) {
      console.error('Export error:', err);
      alert('Failed to export PDF.');
    } finally {
      exportPdfBtn.innerHTML = btnOriginalContent;
      exportPdfBtn.disabled = false;
    }
  });
}

// ── Delete ──
function confirmDelete(id) {
  deleteTargetId = id;
  deleteModal.classList.add('open');
}

deleteCancel.addEventListener('click', () => {
  deleteModal.classList.remove('open');
  deleteTargetId = null;
});

deleteConfirm.addEventListener('click', async () => {
  if (!deleteTargetId) return;
  try {
    await apiDelete(`/api/delete?id=${deleteTargetId}`);
    deleteModal.classList.remove('open');
    deleteTargetId = null;
    loadPosts();
  } catch (err) {
    console.error('Delete error:', err);
    alert('Failed to delete. Please try again.');
  }
});

deleteModal.addEventListener('click', (e) => {
  if (e.target === deleteModal) {
    deleteModal.classList.remove('open');
    deleteTargetId = null;
  }
});

// ── Edit Post ──
function openEditModal(id) {
  const post = currentPosts.find(p => p.id === id);
  if (!post) return;
  
  editError.classList.add('hidden');
  editId.value = post.id;
  editTopic.value = post.topic || '';
  editChannel.value = post.channel || 'other';
  
  // Format dates for input type="date"
  let dateVal = '';
  if (post.post_date) {
    dateVal = post.post_date.split('T')[0];
  } else if (post.created_at) {
    dateVal = post.created_at.split('T')[0];
  }
  editDate.value = dateVal;
  
  editScreenshot.value = ''; // clear previous file selection
  editModal.classList.add('open');
}

function closeEditModal() {
  editModal.classList.remove('open');
}

editCloseModal.addEventListener('click', closeEditModal);
editCancel.addEventListener('click', closeEditModal);
editModal.addEventListener('click', (e) => {
  if (e.target === editModal) closeEditModal();
});

editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  editError.classList.add('hidden');
  
  const originalText = editSaveBtn.textContent;
  editSaveBtn.textContent = 'Saving...';
  editSaveBtn.disabled = true;
  
  try {
    const payload = {
      id: parseInt(editId.value),
      topic: editTopic.value,
      channel: editChannel.value,
      post_date: editDate.value
    };
    
    // Process screenshot if provided
    if (editScreenshot.files && editScreenshot.files.length > 0) {
      editSaveBtn.textContent = 'Uploading image...';
      const file = editScreenshot.files[0];
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      payload.screenshot = base64;
    }
    
    await apiPost('/api/edit', JSON.stringify(payload));
    
    closeEditModal();
    loadPosts();
  } catch (err) {
    console.error('Edit error:', err);
    editError.textContent = err.message || 'Failed to save changes. Please try again.';
    editError.classList.remove('hidden');
  } finally {
    editSaveBtn.textContent = originalText;
    editSaveBtn.disabled = false;
  }
});

// ── Keyboard shortcuts ──
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    imageModal.classList.remove('open');
    deleteModal.classList.remove('open');
    if (editModal) editModal.classList.remove('open');
    sidebar.classList.remove('open');
  }
});

// ── Channel Display Names ──
const CHANNEL_NAMES = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  bps_news: 'BPS News',
  ppid_bps: 'PPID BPS',
  other: 'Other',
};

// ── Init ──
if (checkAuth()) {
  loadDashboard();
}
