/**
 * =============================================================================
 * background.js — TextMark Web Highlighter
 * =============================================================================
 *
 * In Chrome Manifest V3, this file runs as a "Service Worker" — a lightweight
 * script that wakes up when needed and goes to sleep when idle.
 *
 * IMPORTANT: Because it's a service worker, you CANNOT store persistent
 * state in JavaScript variables here. All persistence must go through
 * chrome.storage (which is what we do in content.js).
 *
 * WHAT THIS FILE DOES:
 *   1. Responds to the extension being installed or updated
 *   2. Updates the badge count on the extension icon when tabs load
 *   3. Handles messages from popup.js (like "clear all highlights")
 * =============================================================================
 */

// ─────────────────────────────────────────────────────────────────────────────
// EVENT: Extension Installed or Updated
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fires the first time the extension is installed, or when it's updated.
 * We use this to log a message and potentially set default settings.
 */
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') {
    console.log('[TextMark] Extension installed successfully! Happy highlighting.');
  } else if (details.reason === 'update') {
    console.log(`[TextMark] Updated to v${chrome.runtime.getManifest().version}`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// EVENT: Tab Finished Loading → Update Badge
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Whenever a tab finishes loading a page, check Chrome storage to see
 * if there are saved highlights for that URL. If so, show the count
 * as a badge number on the extension icon.
 *
 * This gives users a quick visual indicator that a page has highlights.
 */
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Only act when the tab has fully loaded and has a URL
  if (changeInfo.status !== 'complete' || !tab.url) return;

  // Skip Chrome internal pages (they don't support content scripts)
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) return;

  const storageKey = 'tm_highlights_' + tab.url;

  chrome.storage.local.get([storageKey], result => {
    const highlights = result[storageKey] || [];
    const count = highlights.length;

    if (count > 0) {
      // Show the count on the badge
      chrome.action.setBadgeText({
        text: String(count),
        tabId: tabId,
      });
      // Style the badge with the brand color
      chrome.action.setBadgeBackgroundColor({
        color: '#5B6FE8',
        tabId: tabId,
      });
    } else {
      // No highlights — clear the badge
      chrome.action.setBadgeText({
        text: '',
        tabId: tabId,
      });
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// EVENT: Messages from Popup or Content Scripts
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Listens for messages sent via chrome.runtime.sendMessage().
 *
 * Currently handled actions:
 *
 *   "getHighlightCount" — returns the number of highlights for a given URL
 *       Sent by: popup.js (to display the count on load)
 *       Response: { count: number }
 *
 *   "clearPageHighlights" — deletes all highlights for a given URL from storage
 *       Sent by: popup.js when user clicks "Clear This Page"
 *       Response: { success: true }
 *
 *   "clearAllHighlights" — deletes ALL TextMark data from storage
 *       Sent by: popup.js when user clicks "Clear All Pages"
 *       Response: { success: true, pagesCleared: number }
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

  // ── Get count for a specific page ──
  if (message.action === 'getHighlightCount') {
    const key = 'tm_highlights_' + message.url;
    chrome.storage.local.get([key], result => {
      const count = (result[key] || []).length;
      sendResponse({ count });
    });
    return true; // Keep channel open for async sendResponse
  }

  // ── Clear highlights for one page ──
  if (message.action === 'clearPageHighlights') {
    const key = 'tm_highlights_' + message.url;
    chrome.storage.local.remove([key], () => {
      // Also update the badge on that tab
      chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
        if (tabs[0]) {
          chrome.action.setBadgeText({ text: '', tabId: tabs[0].id });
        }
      });
      sendResponse({ success: true });
    });
    return true;
  }

  // ── Clear highlights for ALL pages ──
  if (message.action === 'clearAllHighlights') {
    chrome.storage.local.get(null, allData => {
      // Filter to only TextMark keys
      const tmKeys = Object.keys(allData).filter(k => k.startsWith('tm_highlights_'));
      chrome.storage.local.remove(tmKeys, () => {
        // Clear badge on current tab
        chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
          if (tabs[0]) {
            chrome.action.setBadgeText({ text: '', tabId: tabs[0].id });
          }
        });
        sendResponse({ success: true, pagesCleared: tmKeys.length });
      });
    });
    return true;
  }

});
