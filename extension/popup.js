// =========================================
// DokPub Extension Popup Logic
// =========================================

const CHANNEL_NAMES = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  bps_news: 'BPS News',
  ppid_bps: 'PPID BPS',
  other: 'Other',
};

// ── DOM ──
const loginView = document.getElementById('login-view');
const loginForm = document.getElementById('login-form');
const loginUsername = document.getElementById('login-username');
const loginPassword = document.getElementById('login-password');
const loginError = document.getElementById('login-error');
const loginBtn = document.getElementById('login-btn');

const detectionBanner = document.getElementById('detection-banner');
const detectionIcon = document.getElementById('detection-icon');
const detectionText = document.getElementById('detection-text');
const screenshotSection = document.getElementById('screenshot-section');
const screenshotPreview = document.getElementById('screenshot-preview');
const screenshotImg = document.getElementById('screenshot-img');
const captureBtn = document.getElementById('capture-btn');
const form = document.getElementById('post-form');
const fieldUrl = document.getElementById('field-url');
const fieldChannel = document.getElementById('field-channel');
const fieldDate = document.getElementById('field-date');
const fieldTopic = document.getElementById('field-topic');
const submitBtn = document.getElementById('submit-btn');
const statusBar = document.getElementById('status-bar');
const statusText = document.getElementById('status-text');
const openDashboard = document.getElementById('open-dashboard');
const apiUrlInput = document.getElementById('api-url');

let screenshotData = null;
let authToken = null;

// ── Init ──
async function init() {
  // Load saved API URL & Auth Token
  const stored = await chrome.storage.local.get(['apiUrl', 'authToken']);
  if (stored.apiUrl) {
    apiUrlInput.value = stored.apiUrl;
  }
  if (stored.authToken) {
    authToken = stored.authToken;
    loginView.classList.add('hidden');
  } else {
    loginView.classList.remove('hidden');
  }

  // Get current tab info
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    showDetection('unknown', 'No active tab detected');
    return;
  }

  fieldUrl.value = tab.url;

  // Try content script extraction
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'extractMetadata' });
    if (response) {
      if (response.channel) fieldChannel.value = response.channel;
      fieldTopic.value = response.topic || tab.title || '';
      if (response.postDate) fieldDate.value = response.postDate;

      // Force priority for URL date extraction (handles cases where content script is out of sync)
      if (response.channel === 'bps_news') {
        const urlMatch = new URL(tab.url).pathname.match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
        if (urlMatch) fieldDate.value = `${urlMatch[1]}-${urlMatch[2]}-${urlMatch[3]}`;
      }

      const channelName = CHANNEL_NAMES[response.channel] || response.channel;
      showDetection('detected', `Detected: ${channelName}`);
    } else {
      autoDetectFromUrl(tab.url);
      fieldTopic.value = tab.title || '';
    }
  } catch (e) {
    // Content script not injected (e.g., non-matching site)
    autoDetectFromUrl(tab.url);
    fieldTopic.value = tab.title || '';
  }

  // Set date to today if not detected
  if (!fieldDate.value) {
    fieldDate.value = new Date().toISOString().split('T')[0];
  }

  // Auto-capture screenshot
  if (authToken) {
    setTimeout(captureScreenshot, 500);
  }

  // Update dashboard link
  updateDashboardLink();
}

// ── Authentication ──
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');

  const apiUrl = apiUrlInput.value.trim();
  if (!apiUrl) {
    loginError.textContent = 'Set API URL first at the bottom';
    loginError.classList.remove('hidden');
    return;
  }

  loginBtn.disabled = true;
  loginBtn.querySelector('span').textContent = 'Logging in...';

  try {
    const res = await fetch(`${apiUrl}/api/login`, {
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
      await chrome.storage.local.set({ authToken });
      loginView.classList.add('hidden');
      setTimeout(captureScreenshot, 500);
    } else {
      loginError.textContent = data.error || 'Invalid credentials';
      loginError.classList.remove('hidden');
    }
  } catch (err) {
    loginError.textContent = 'API Connection failed';
    loginError.classList.remove('hidden');
  } finally {
    loginBtn.disabled = false;
    loginBtn.querySelector('span').textContent = 'Login';
  }
});

function autoDetectFromUrl(url) {
  const urlObj = new URL(url);
  const hostname = urlObj.hostname;
  
  if (hostname.includes('instagram.com')) {
    fieldChannel.value = 'instagram';
    showDetection('detected', 'Detected: Instagram');
  } else if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) {
    fieldChannel.value = 'youtube';
    showDetection('detected', 'Detected: YouTube');
  } else if (hostname.includes('bungokab.bps.go.id')) {
    fieldChannel.value = 'bps_news';
    showDetection('detected', 'Detected: BPS News');

    // Extract date directly from URL if possible
    const urlMatch = urlObj.pathname.match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
    if (urlMatch) fieldDate.value = `${urlMatch[1]}-${urlMatch[2]}-${urlMatch[3]}`;
  } else if (hostname.includes('ppid.bps.go.id')) {
    fieldChannel.value = 'ppid_bps';
    showDetection('detected', 'Detected: PPID BPS');
  } else {
    fieldChannel.value = 'other';
    showDetection('unknown', 'Platform not detected — set manually');
  }
}

function showDetection(type, message) {
  detectionBanner.className = `detection-banner ${type}`;
  detectionText.textContent = message;

  if (type === 'detected') {
    detectionIcon.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
        <polyline points="22 4 12 14.01 9 11.01"/>
      </svg>`;
  }
}

// ── Screenshot Capture ──
async function captureScreenshot() {
  captureBtn.disabled = true;
  captureBtn.querySelector('span').textContent = 'Capturing...';
  showStatus('loading', 'Auto-capturing screenshot...');

  try {
    const response = await chrome.runtime.sendMessage({ action: 'captureScreenshot' });
    
    if (response && response.error) {
      showStatus('error', `Capture failed: ${response.error}`);
    } else if (response && response.screenshot) {
      screenshotData = response.screenshot;
      screenshotImg.src = screenshotData;
      screenshotImg.classList.remove('hidden');
      const placeholder = screenshotPreview.querySelector('.screenshot-placeholder');
      if (placeholder) placeholder.classList.add('hidden');
      showStatus('success', 'Screenshot captured!');
    }
  } catch (err) {
    showStatus('error', 'Failed to capture screenshot');
    console.error(err);
  }

  captureBtn.disabled = false;
  captureBtn.querySelector('span').textContent = 'Capture Screenshot';
}

captureBtn.addEventListener('click', captureScreenshot);

// ── Form Submit ──
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const apiUrl = apiUrlInput.value.trim();
  if (!apiUrl) {
    showStatus('error', 'Please set the API URL in settings below');
    apiUrlInput.focus();
    return;
  }

  // Save API URL
  await chrome.storage.local.set({ apiUrl });

  const payload = {
    url: fieldUrl.value,
    post_date: fieldDate.value || null,
    topic: fieldTopic.value.trim() || null,
    channel: fieldChannel.value,
    screenshot: screenshotData || null,
  };

  submitBtn.disabled = true;
  submitBtn.querySelector('span').textContent = 'Saving...';
  document.body.classList.add('loading');
  showStatus('loading', 'Uploading screenshot & saving...');

    try {
      const res = await fetch(`${apiUrl}/api/posts`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        authToken = null;
        await chrome.storage.local.remove(['authToken']);
        loginView.classList.remove('hidden');
        showStatus('error', 'Session expired. Please login again.');
        return; // UI is reset by the finally block
      }

      let data;
      const contentType = res.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        if (text.includes("TimeoutErr") || res.status === 504) {
          throw new Error("Server timeout. Database or image upload took too long.");
        }
        throw new Error(`Server error (${res.status}): ${text.substring(0, 50)}...`);
      }

      if (res.ok && data.success) {
        showStatus('success', '✓ Post saved successfully!');
        screenshotData = null;
        screenshotImg.classList.add('hidden');
        const placeholder = screenshotPreview.querySelector('.screenshot-placeholder');
        if (placeholder) placeholder.classList.remove('hidden');
      } else {
        showStatus('error', data.error || 'Failed to save post');
      }
    } catch (err) {
      showStatus('error', `Save failed: ${err.message}`);
      console.error(err);
    } finally {
      submitBtn.disabled = false;
      submitBtn.querySelector('span').textContent = 'Save to Database';
      document.body.classList.remove('loading');
    }
  });

// ── Dashboard Link ──
function updateDashboardLink() {
  openDashboard.addEventListener('click', (e) => {
    e.preventDefault();
    const apiUrl = apiUrlInput.value.trim();
    if (apiUrl) {
      chrome.tabs.create({ url: apiUrl });
    } else {
      showStatus('error', 'Set API URL first to open dashboard');
    }
  });
}

// ── API URL auto-save ──
apiUrlInput.addEventListener('change', async () => {
  const url = apiUrlInput.value.trim();
  if (url) {
    await chrome.storage.local.set({ apiUrl: url });
    showStatus('success', 'API URL saved');
  }
});

// ── Status ──
function showStatus(type, message) {
  statusBar.className = `status-bar ${type}`;
  statusText.textContent = message;

  if (type === 'success') {
    setTimeout(() => {
      statusBar.classList.add('hidden');
    }, 3000);
  }
}

// ── Hotkeys ──
document.addEventListener('keydown', (e) => {
  // Ctrl+Enter or Cmd+Enter to submit form
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    // Only submit if login is hidden and button isn't disabled
    if (loginView.classList.contains('hidden') && !submitBtn.disabled) {
      form.requestSubmit();
    }
  }
});

// ── Start ──
init();
