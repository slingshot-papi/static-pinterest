(function () {
  "use strict";

  const HISTORY_KEY = "pinsave_static_history_v1";
  const CONSENT_KEY = "pinsave_cookie_consent_v1";

  const form = document.getElementById("download-form");
  const urlInput = document.getElementById("pin-url");
  const pasteBtn = document.getElementById("paste-btn");
  const proxySelect = document.getElementById("proxy-select");
  const customProxyWrap = document.getElementById("custom-proxy-wrap");
  const customProxyInput = document.getElementById("custom-proxy-url");
  const statusBanner = document.getElementById("status-banner");
  const resultCard = document.getElementById("result-card");
  const resultMediaWrap = document.getElementById("result-media-wrap");
  const resultTitle = document.getElementById("result-title");
  const resultInfo = document.getElementById("result-info");
  const downloadBtn = document.getElementById("download-link");
  const openTabLink = document.getElementById("open-tab-link");
  const copyUrlBtn = document.getElementById("copy-url-btn");
  const saveObsidianBtn = document.getElementById("save-obsidian-btn");
  const historyList = document.getElementById("history-list");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  const bookmarkletLink = document.getElementById("bookmarklet-link");
  const copyBookmarkletBtn = document.getElementById("copy-bookmarklet-btn");
  const navToggle = document.getElementById("nav-toggle");
  const primaryNav = document.getElementById("primary-nav");
  const cookieBanner = document.getElementById("cookie-banner");
  const acceptCookiesBtn = document.getElementById("accept-cookies-btn");
  const declineCookiesBtn = document.getElementById("decline-cookies-btn");
  const yearEl = document.getElementById("year");

  let currentMedia = null;

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Mobile navigation toggle
  if (navToggle && primaryNav) {
    navToggle.addEventListener("click", function () {
      const isOpen = primaryNav.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });
  }

  // Cookie consent banner
  if (cookieBanner) {
    const savedConsent = localStorage.getItem(CONSENT_KEY);
    if (!savedConsent) {
      cookieBanner.classList.remove("hidden");
    }
    if (acceptCookiesBtn) {
      acceptCookiesBtn.addEventListener("click", function () {
        localStorage.setItem(CONSENT_KEY, "accepted");
        cookieBanner.classList.add("hidden");
      });
    }
    if (declineCookiesBtn) {
      declineCookiesBtn.addEventListener("click", function () {
        localStorage.setItem(CONSENT_KEY, "essential");
        cookieBanner.classList.add("hidden");
      });
    }
  }

  if (!form) {
    return;
  }

  function showStatus(message, type) {
    statusBanner.textContent = message;
    statusBanner.className = "status-banner " + (type || "info");
    statusBanner.classList.remove("hidden");
  }

  function hideStatus() {
    statusBanner.classList.add("hidden");
  }

  function upgradePinimgUrl(url) {
    return url.replace(
      /^(https?:\/\/i\.pinimg\.com\/)(?:236x|474x|564x|736x|1200x)(\/)/i,
      "$1originals$2"
    );
  }

  function isDirectMediaUrl(url) {
    return /^https?:\/\/(?:i|v)\.pinimg\.com\//i.test(url) ||
      /\.(?:jpg|jpeg|png|webp|gif|mp4)(?:\?.*)?$/i.test(url);
  }

  function detectMediaType(url) {
    return /\.mp4(?:\?.*)?$/i.test(url) || /^https?:\/\/v\.pinimg\.com\//i.test(url)
      ? "video"
      : "image";
  }

  function extractFromHtml(html, sourceUrl) {
    const ogVideo = html.match(/<meta[^>]+property=["']og:video(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video(?::secure_url)?["']/i);
    const ogImage = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<title>([^<]+)<\/title>/i);

    const mp4Match = html.match(/https:\/\/v\.pinimg\.com\/videos\/[^\s"'\\<]+\.mp4/i);
    const origImgMatch = html.match(/https:\/\/i\.pinimg\.com\/originals\/[^\s"'\\<]+/i);
    const largeImgMatch = html.match(/https:\/\/i\.pinimg\.com\/(?:736x|564x|474x)\/[^\s"'\\<]+/i);

    let mediaUrl = null;
    let fallbackUrl = null;
    let mediaType = "image";

    if (mp4Match) {
      mediaUrl = mp4Match[0];
      mediaType = "video";
    } else if (ogVideo && /\.mp4/i.test(ogVideo[1])) {
      mediaUrl = ogVideo[1];
      mediaType = "video";
    } else if (origImgMatch) {
      mediaUrl = origImgMatch[0];
      fallbackUrl = largeImgMatch ? largeImgMatch[0] : null;
      mediaType = "image";
    } else if (ogImage) {
      fallbackUrl = ogImage[1];
      mediaUrl = upgradePinimgUrl(ogImage[1]);
      mediaType = "image";
    } else if (largeImgMatch) {
      fallbackUrl = largeImgMatch[0];
      mediaUrl = upgradePinimgUrl(largeImgMatch[0]);
      mediaType = "image";
    }

    if (!mediaUrl) {
      return null;
    }

    return {
      mediaUrl: mediaUrl.replace(/\\u002F/g, "/"),
      fallbackUrl: fallbackUrl ? fallbackUrl.replace(/\\u002F/g, "/") : null,
      mediaType: mediaType,
      title: ogTitle ? ogTitle[1].trim() : "Pinterest Media",
      sourceUrl: sourceUrl,
      fetchedAt: new Date().toISOString()
    };
  }

  function getRelayCandidates(targetUrl) {
    const mode = proxySelect.value;
    if (mode === "direct") {
      return [];
    }
    if (mode === "custom") {
      const prefix = (customProxyInput.value || "").trim();
      if (!prefix) {
        throw new Error("Please enter a custom CORS relay prefix URL.");
      }
      return [{ name: "custom", url: prefix + encodeURIComponent(targetUrl), type: "text" }];
    }

    const list = [
      { name: "allorigins-json", url: "https://api.allorigins.win/get?url=" + encodeURIComponent(targetUrl), type: "allorigins" },
      { name: "codetabs", url: "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(targetUrl), type: "text" },
      { name: "corsproxy", url: "https://corsproxy.io/?" + encodeURIComponent(targetUrl), type: "text" }
    ];

    if (mode === "corsproxy") {
      return [list[2], list[0], list[1]];
    }
    return list;
  }

  async function fetchTextViaRelays(targetUrl) {
    const candidates = getRelayCandidates(targetUrl);
    if (!candidates.length) {
      throw new Error(
        "Direct mode cannot read pinterest.com pages due to browser CORS rules. Switch to a CORS Relay in Static Mode Options or use the Zero-Proxy Bookmarklet."
      );
    }

    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      try {
        const resp = await fetch(c.url);
        if (!resp.ok) {
          lastErr = new Error("Relay " + c.name + " returned HTTP " + resp.status);
          continue;
        }
        if (c.type === "allorigins") {
          const data = await resp.json();
          if (data && data.contents) return data.contents;
        } else {
          const text = await resp.text();
          if (text) return text;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error("All CORS relays failed. Try the Zero-Proxy Bookmarklet directly on Pinterest.");
  }

  async function resolvePinUrl(rawUrl) {
    const cleanUrl = rawUrl.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      throw new Error("Please enter a valid http:// or https:// URL.");
    }

    if (isDirectMediaUrl(cleanUrl)) {
      const upgraded = upgradePinimgUrl(cleanUrl);
      return {
        mediaUrl: upgraded,
        fallbackUrl: cleanUrl !== upgraded ? cleanUrl : null,
        mediaType: detectMediaType(upgraded),
        title: "Pinterest Direct Media",
        sourceUrl: cleanUrl,
        fetchedAt: new Date().toISOString()
      };
    }

    // 1. Try HTML extraction via CORS relays
    try {
      const html = await fetchTextViaRelays(cleanUrl);
      const extracted = extractFromHtml(html, cleanUrl);
      if (extracted) return extracted;
    } catch (_) {
      // Fall through to oEmbed
    }

    // 2. Fallback: Pinterest oEmbed JSON endpoint via CORS relays
    const oembedUrl = "https://www.pinterest.com/oembed.json?url=" + encodeURIComponent(cleanUrl);
    const oembedRaw = await fetchTextViaRelays(oembedUrl);
    const oembed = JSON.parse(oembedRaw);
    if (oembed && oembed.thumbnail_url) {
      const upgraded = upgradePinimgUrl(oembed.thumbnail_url);
      return {
        mediaUrl: upgraded,
        fallbackUrl: oembed.thumbnail_url,
        mediaType: "image",
        title: oembed.title || "Pinterest Media",
        sourceUrl: cleanUrl,
        fetchedAt: new Date().toISOString()
      };
    }

    throw new Error("Could not extract media from that Pin URL. Use the Zero-Proxy Bookmarklet directly on Pinterest.");
  }

  function renderResult(item) {
    currentMedia = item;
    resultMediaWrap.innerHTML = "";

    if (item.mediaType === "video") {
      const video = document.createElement("video");
      video.src = item.mediaUrl;
      video.controls = true;
      video.playsInline = true;
      resultMediaWrap.appendChild(video);
    } else {
      const img = document.createElement("img");
      img.src = item.mediaUrl;
      img.alt = item.title || "Pinterest image preview";
      img.loading = "lazy";
      img.addEventListener("error", function () {
        if (item.fallbackUrl && img.src !== item.fallbackUrl) {
          img.src = item.fallbackUrl;
          currentMedia.mediaUrl = item.fallbackUrl;
          resultInfo.textContent = item.fallbackUrl;
          if (openTabLink) openTabLink.href = item.fallbackUrl;
        }
      });
      resultMediaWrap.appendChild(img);
    }

    resultTitle.textContent = item.title || "Pinterest Media";
    resultInfo.textContent = item.mediaUrl;
    if (openTabLink) {
      openTabLink.href = item.mediaUrl;
    }
    resultCard.classList.remove("hidden");
  }

  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    } catch (_) {
      return [];
    }
  }

  function saveToHistory(item) {
    const list = loadHistory().filter(function (entry) {
      return entry.mediaUrl !== item.mediaUrl;
    });
    list.unshift(item);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 15)));
    renderHistory();
  }

  function renderHistory() {
    const list = loadHistory();
    historyList.innerHTML = "";
    if (!list.length) {
      historyList.innerHTML = '<p class="empty-state">No media fetched yet in this browser.</p>';
      return;
    }

    list.forEach(function (item) {
      const row = document.createElement("div");
      row.className = "history-item";

      const meta = document.createElement("div");
      meta.className = "history-item-meta";

      const title = document.createElement("div");
      title.className = "history-item-title";
      title.textContent = item.title || item.mediaUrl;

      const date = document.createElement("div");
      date.className = "history-item-date";
      date.textContent = new Date(item.fetchedAt).toLocaleString();

      meta.appendChild(title);
      meta.appendChild(date);

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn btn-secondary btn-sm";
      openBtn.textContent = "Preview";
      openBtn.addEventListener("click", function () {
        renderResult(item);
        resultCard.scrollIntoView({ behavior: "smooth" });
      });

      row.appendChild(meta);
      row.appendChild(openBtn);
      historyList.appendChild(row);
    });
  }

  function exportObsidianNote(item) {
    const dateStr = item.fetchedAt.slice(0, 10);
    const safeTitle = (item.title || "Pinterest Media").replace(/"/g, '\\"');
    const md = [
      "---",
      'title: "' + safeTitle + '"',
      "type: pinterest-media",
      "media_type: " + item.mediaType,
      "source_url: " + item.sourceUrl,
      "media_url: " + item.mediaUrl,
      "saved_at: " + item.fetchedAt,
      "tags: [pinterest, media-archive]",
      "---",
      "",
      "# " + (item.title || "Pinterest Media"),
      "",
      "- **Source**: " + item.sourceUrl,
      "- **Media URL**: " + item.mediaUrl,
      "- **Saved**: [[" + dateStr + "]]",
      "",
      item.mediaType === "video"
        ? "[Watch Video](" + item.mediaUrl + ")"
        : "![" + safeTitle + "](" + item.mediaUrl + ")",
      ""
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pin-" + dateStr + "-" + Date.now() + ".md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function fetchBlobWithFallback(mediaUrl) {
    try {
      const direct = await fetch(mediaUrl);
      if (direct.ok) return await direct.blob();
    } catch (_) {
      // Direct fetch blocked by CORS; try CORS relays
    }

    const relayUrls = [
      "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(mediaUrl),
      "https://corsproxy.io/?" + encodeURIComponent(mediaUrl)
    ];

    for (let i = 0; i < relayUrls.length; i++) {
      try {
        const resp = await fetch(relayUrls[i]);
        if (resp.ok) return await resp.blob();
      } catch (_) {
        // Try next relay
      }
    }
    throw new Error("CORS blocked binary download");
  }

  downloadBtn.addEventListener("click", async function () {
    if (!currentMedia) return;
    try {
      showStatus("Downloading media file...", "info");
      const blob = await fetchBlobWithFallback(currentMedia.mediaUrl);
      const blobUrl = URL.createObjectURL(blob);
      const tempA = document.createElement("a");
      tempA.href = blobUrl;
      const ext = currentMedia.mediaType === "video" ? "mp4" : "jpg";
      tempA.download = "pinsave-" + Date.now() + "." + ext;
      document.body.appendChild(tempA);
      tempA.click();
      tempA.remove();
      URL.revokeObjectURL(blobUrl);
      showStatus("Download started!", "success");
    } catch (_) {
      showStatus('Direct download was blocked by browser CORS. Click "Open in New Tab" and save from there.', "error");
    }
  });

  proxySelect.addEventListener("change", function () {
    if (proxySelect.value === "custom") {
      customProxyWrap.classList.remove("hidden");
    } else {
      customProxyWrap.classList.add("hidden");
    }
  });

  pasteBtn.addEventListener("click", async function () {
    try {
      const text = await navigator.clipboard.readText();
      urlInput.value = text.trim();
      urlInput.focus();
    } catch (_) {
      showStatus("Clipboard permission denied. Please paste manually.", "error");
    }
  });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    hideStatus();
    const rawUrl = urlInput.value.trim();
    if (!rawUrl) {
      showStatus("Please paste a Pinterest URL first.", "error");
      return;
    }

    try {
      showStatus("Resolving media...", "info");
      const media = await resolvePinUrl(rawUrl);
      renderResult(media);
      saveToHistory(media);
      showStatus("Media ready to preview and download.", "success");
    } catch (err) {
      showStatus(err.message || "Failed to resolve media.", "error");
    }
  });

  copyUrlBtn.addEventListener("click", async function () {
    if (!currentMedia) return;
    try {
      await navigator.clipboard.writeText(currentMedia.mediaUrl);
      showStatus("Media URL copied to clipboard.", "success");
    } catch (_) {
      showStatus("Could not copy URL automatically.", "error");
    }
  });

  saveObsidianBtn.addEventListener("click", function () {
    if (!currentMedia) return;
    exportObsidianNote(currentMedia);
    showStatus("Exported Obsidian Markdown note (.md).", "success");
  });

  clearHistoryBtn.addEventListener("click", function () {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });

  const currentBaseUrl = window.location.href.split("#")[0].split("?")[0];
  const bookmarkletCode =
    "javascript:(function(){var v=document.querySelector('video');var m=v&&v.src?v.src:'';if(!m){var imgs=[].slice.call(document.querySelectorAll('img')).filter(function(i){return /pinimg\\.com/.test(i.src)}).sort(function(a,b){return (b.naturalWidth*b.naturalHeight)-(a.naturalWidth*a.naturalHeight)});if(imgs[0])m=imgs[0].src.replace(/\\/(236x|474x|564x|736x)\\//,'/originals/');}if(!m){alert('No Pinterest media found on this page.');return;}window.open('" +
    currentBaseUrl +
    "?media='+encodeURIComponent(m)+'&title='+encodeURIComponent(document.title),'_blank');})();";

  if (bookmarkletLink) {
    bookmarkletLink.href = bookmarkletCode;
  }

  if (copyBookmarkletBtn) {
    copyBookmarkletBtn.addEventListener("click", async function () {
      try {
        await navigator.clipboard.writeText(bookmarkletCode);
        showStatus("Bookmarklet code copied! Create a new bookmark and paste it as the URL.", "success");
      } catch (_) {
        showStatus("Could not copy bookmarklet code.", "error");
      }
    });
  }

  const params = new URLSearchParams(window.location.search);
  const incomingMedia = params.get("media");
  if (incomingMedia) {
    const incomingTitle = params.get("title") || "Pinterest Media";
    const item = {
      mediaUrl: upgradePinimgUrl(incomingMedia),
      fallbackUrl: incomingMedia,
      mediaType: detectMediaType(incomingMedia),
      title: incomingTitle,
      sourceUrl: incomingMedia,
      fetchedAt: new Date().toISOString()
    };
    renderResult(item);
    saveToHistory(item);
    showStatus("Loaded media from Zero-Proxy Bookmarklet!", "success");
  }

  renderHistory();
})();
