// =========================================
// DokPub Content Script
// Auto-detects platform and extracts post metadata
// =========================================

(function () {
  'use strict';

  /**
   * Detect which platform we're on
   */
  function detectChannel() {
    const hostname = window.location.hostname;
    const url = window.location.href;

    if (hostname.includes('instagram.com')) return 'instagram';
    if (hostname.includes('youtube.com') || hostname.includes('youtu.be')) return 'youtube';
    if (hostname.includes('bungokab.bps.go.id') && url.includes('/news')) return 'bps_news';
    if (hostname.includes('ppid.bps.go.id')) return 'ppid_bps';
    return 'other';
  }

  /**
   * Extract metadata based on the detected channel
   */
  function extractMetadata() {
    const channel = detectChannel();
    const url = window.location.href;
    let topic = '';
    let postDate = '';

    switch (channel) {
      case 'instagram':
        topic = extractInstagramMeta();
        postDate = extractInstagramDate();
        break;
      case 'youtube':
        topic = extractYouTubeMeta();
        postDate = extractYouTubeDate();
        break;
      case 'bps_news':
        topic = extractBPSNewsMeta();
        postDate = extractBPSNewsDate();
        break;
      case 'ppid_bps':
        topic = extractPPIDMeta();
        postDate = extractPPIDDate();
        break;
      default:
        topic = document.title;
        break;
    }

    // Clean up typical greeting prefixes before returning
    if (topic) {
      topic = topic.replace(/Halo #SahabatData\s*👋?/gi, '').trim();
      // Strip any lingering leading characters like dashes or commas that might have followed the greeting
      topic = topic.replace(/^[-:,|\s]+/, '').trim();
    }

    return { url, channel, topic, postDate };
  }

  // Smart truncation helper that doesn't split words in half
  function truncateWordSafe(text, maxLength) {
    if (!text) return '';
    text = text.trim();
    if (text.length <= maxLength) return text;
    
    // Find the last space inside the allowed length
    const substr = text.substring(0, maxLength);
    const lastSpace = substr.lastIndexOf(' ');
    
    // If there's a space, cleanly cut it there. Otherwise, strictly cut at the limit.
    if (lastSpace > 0) {
      return substr.substring(0, lastSpace) + '...';
    }
    return substr + '...';
  }

  // ── Instagram ──
  function extractInstagramMeta() {
    // Note: Instagram is a Single Page App (SPA). When navigating between posts without a full refresh,
    // <meta> tags like og:description become completely STALE. We MUST read directly from the visible DOM first.
    
    // 1. DOM Scraping (Guarantees fresh content)
    // We look across the entire body since 'article' is missing on Reels/IGTV views
    const textNodes = Array.from(document.querySelectorAll('h1, span[dir="auto"]'));
    let longestText = '';
    
    for (const node of textNodes) {
      const text = node.textContent ? node.textContent.trim() : '';
      if (text.length > longestText.length && text.length < 3000) { // Limit unrealistic massive blobs
        longestText = text;
      }
    }
    
    if (longestText.length > 20) {
      // Often the longest visible text string on any Instagram view is the caption!
      return truncateWordSafe(longestText, 200);
    }

    // 2. Fallback to document title (Instagram's React app usually updates this fairly well)
    if (document.title && document.title.includes(' on Instagram: ')) {
      let cap = document.title.split(' on Instagram: ')[1] || '';
      return truncateWordSafe(cap.replace(/^"|"$/g, ''), 200) || document.title;
    }

    // 3. Last Resort: og:description / og:title (Might be stale if navigated via SPA!)
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc && ogDesc.content) {
      let text = ogDesc.content;
      if (text.includes(' - ') && text.includes(': "')) {
        text = text.split(': "').slice(1).join(': "').replace(/"$/, ''); 
      }
      if (text.trim() && text !== 'Instagram') return truncateWordSafe(text, 200);
    }
    
    return document.title;
  }

  function extractInstagramDate() {
    // Method 1: The standard <time> element
    const timeEl = document.querySelector('time[datetime]');
    if (timeEl) return timeEl.getAttribute('datetime').split('T')[0];
    
    // Method 2: The meta tag containing the published time
    const metaDate = document.querySelector('meta[property="article:published_time"]');
    if (metaDate) return metaDate.content.split('T')[0];

    return '';
  }

  // ── YouTube ──
  function extractYouTubeMeta() {
    // Video title
    const titleEl = document.querySelector(
      'h1.ytd-watch-metadata yt-formatted-string, h1.ytd-video-primary-info-renderer'
    );
    if (titleEl) return titleEl.textContent.trim();

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) return ogTitle.content;

    return document.title.replace(' - YouTube', '').trim();
  }

  function extractYouTubeDate() {
    // Try info string with date
    const dateEl = document.querySelector('#info-strings yt-formatted-string');
    if (dateEl) {
      const text = dateEl.textContent.trim();
      // Try to parse "Jan 1, 2025" style dates
      const parsed = new Date(text);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split('T')[0];
      }
    }

    const ogDate = document.querySelector('meta[itemprop="datePublished"]');
    if (ogDate) return ogDate.content.split('T')[0];

    return '';
  }

  // ── BPS News (bungokab.bps.go.id/id/news) ──
  function extractBPSNewsMeta() {
    // Detail article title
    const detailTitle = document.querySelector('.news-detail h1, .detail-title, h1.title, article h1');
    if (detailTitle) return detailTitle.textContent.trim();

    // List view - first headline
    const listTitle = document.querySelector('a.news-title, .list-news-title, .news-item h4, .news-list-content h3');
    if (listTitle) return listTitle.textContent.trim();

    // og:title
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) return ogTitle.content;

    return document.title;
  }

  function extractBPSNewsDate() {
    // 1. Try extracting exact date from URL pattern: /YYYY/MM/DD/ (Best approach)
    const urlMatch = window.location.pathname.match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
    if (urlMatch) {
      return `${urlMatch[1]}-${urlMatch[2]}-${urlMatch[3]}`;
    }

    // 2. Fallback: find BPS news specific formatting like "2 Juni 2025 | Kegiatan Statistik Lainnya"
    // that may be in a <p> tag, typically separated by "|"
    const pElements = Array.from(document.querySelectorAll('p[data-asw-orgfontsize], p'));
    for (const p of pElements) {
      const text = p.textContent.trim();
      if (text.includes('|')) {
        const potentialDate = text.split('|')[0].trim();
        // Check if it somewhat matches a date format (e.g. starts with digit 1-31)
        if (/^\d{1,2}\s+[a-zA-Z]+\s+\d{4}/.test(potentialDate)) {
          // Parse Indonesian date to YYYY-MM-DD
          const months = {
            'januari': '01', 'februari': '02', 'maret': '03', 'april': '04',
            'mei': '05', 'juni': '06', 'juli': '07', 'agustus': '08',
            'september': '09', 'oktober': '10', 'november': '11', 'desember': '12',
            'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04',
            'jun': '06', 'jul': '07', 'agu': '08', 'sep': '09',
            'okt': '10', 'nov': '11', 'des': '12'
          };
          const parts = potentialDate.toLowerCase().split(' ');
          if (parts.length >= 3) {
            const d = parts[0].padStart(2, '0');
            const m = months[parts[1]] || '01';
            const y = parts[2];
            return `${y}-${m}-${d}`;
          }
          return potentialDate;
        }
      }
    }

    // Look for date elements
    const dateEl = document.querySelector('.news-date, .detail-date, time[datetime], .date, .news-item .post-date');
    if (dateEl) {
      const dt = dateEl.getAttribute('datetime');
      if (dt) return dt.split('T')[0];

      // Try text content
      const text = dateEl.textContent.trim();
      const parsed = new Date(text);
      if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
      
      // Try to find YYYY-MM-DD pattern
      const match = text.match(/\d{4}-\d{2}-\d{2}/);
      if (match) return match[0];
    }

    return '';
  }

  // ── PPID BPS ──
  function extractPPIDMeta() {
    // Detail view
    const detailTitle = document.querySelector('h1, h2, .title, .detail-title');
    if (detailTitle) return detailTitle.textContent.trim();

    // Table view (common for PPID list results)
    const tableTitle = document.querySelector('table tr td a, .table-responsive table tr:nth-child(1) td:nth-child(2)');
    if (tableTitle) return tableTitle.textContent.trim();

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) return ogTitle.content;

    return document.title;
  }

  function extractPPIDDate() {
    // Specific elements for PPID
    const dateEl = document.querySelector('time[datetime], .date, .tanggal, .posted-at, table tr td:last-child');
    if (dateEl) {
      const dt = dateEl.getAttribute('datetime');
      if (dt) return dt.split('T')[0];
      
      const text = dateEl.textContent.trim();
      const parsed = new Date(text);
      if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
      
      const match = text.match(/\d{4}-\d{2}-\d{2}/);
      if (match) return match[0];
    }
    return '';
  }

  // ── Listen for messages from popup ──
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'extractMetadata') {
      const data = extractMetadata();
      sendResponse(data);
    }
    return true; // Keep channel open for async response
  });
})();
