/**
 * =============================================================================
 * popup.js — TextMark Web Highlighter
 * =============================================================================
 *
 * This script runs inside popup.html — the small window that appears
 * when the user clicks the TextMark icon in Chrome's toolbar.
 *
 * NOTE: popup.js cannot directly access the webpage's DOM. Instead:
 *   - It reads Chrome storage directly to get highlight counts
 *   - It sends messages to content.js (via chrome.tabs.sendMessage)
 *     to manipulate the DOM on the current page
 *   - It sends messages to background.js (via chrome.runtime.sendMessage)
 *     for storage operations
 *
 * WHAT THIS FILE DOES:
 *   1. On load: gets the current tab URL and displays highlight count
 *   2. "Clear This Page" button: deletes highlights for current URL
 *   3. "Clear All Pages" button: wipes all TextMark storage
 *   4. Shows a toast notification after each action
 * =============================================================================
 */

// ─────────────────────────────────────────────────────────────────────────────
// DOM REFERENCES
// ─────────────────────────────────────────────────────────────────────────────

const countNumber  = document.getElementById('countNumber');  // Badge count
const clearPageBtn = document.getElementById('clearPageBtn'); // "Clear This Page" btn
const clearAllBtn  = document.getElementById('clearAllBtn');  // "Clear All" btn
const toastEl      = document.getElementById('toast');        // Toast message div

// ─────────────────────────────────────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────────────────────────────────────

/** The URL of the current active tab. Set on load. */
let currentTabUrl = '';

/** The ID of the current active tab. Set on load. */
let currentTabId  = null;

// ─────────────────────────────────────────────────────────────────────────────
// INITIALIZATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Runs when the popup DOM is fully loaded.
 * Gets the active tab info, then loads the highlight count.
 */
document.addEventListener('DOMContentLoaded', () => {
  // Query Chrome for the currently active tab in the current window
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs[0]) return;

    currentTabUrl = tabs[0].url || '';
    currentTabId  = tabs[0].id;

    // Load and display the highlight count for this page
    loadHighlightCount();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// HIGHLIGHT COUNT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Reads Chrome storage directly to get the highlight count
 * for the current page URL, then updates the badge in the header.
 */
function loadHighlightCount() {
  const key = 'tm_highlights_' + currentTabUrl;

  chrome.storage.local.get([key], result => {
    const highlights = result[key] || [];
    updateCountDisplay(highlights.length);
  });
}

/**
 * Updates the count number displayed in the header badge.
 *
 * @param {number} count
 */
function updateCountDisplay(count) {
  countNumber.textContent = count;
}

// ─────────────────────────────────────────────────────────────────────────────
// BUTTON: CLEAR THIS PAGE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * When "Clear This Page" is clicked:
 *   1. Remove the highlights from Chrome storage for this URL
 *   2. Send a message to content.js to remove <mark> elements from the DOM
 *   3. Update the count display to 0
 *   4. Show a confirmation toast
 */
clearPageBtn.addEventListener('click', () => {
  if (!currentTabUrl) return;

  clearPageBtn.disabled = true; // Prevent double-clicks

  const key = 'tm_highlights_' + currentTabUrl;

  // Step 1: Remove from Chrome storage
  chrome.storage.local.remove([key], () => {

    // Step 2: Tell content.js to remove highlights from the visible DOM
    //         This only works if content.js is injected on this page.
    //         We wrap in try/catch in case the tab is a chrome:// page.
    try {
      chrome.tabs.sendMessage(
        currentTabId,
        { action: 'removeAllHighlightsFromDOM' },
        response => {
          // Ignore chrome.runtime.lastError — it just means the
          // content script wasn't injectable on this page type
          void chrome.runtime.lastError;
        }
      );
    } catch (e) {
      // Tab may be a chrome:// page — silently ignore
    }

    // Step 3: Update display
    updateCountDisplay(0);

    // Step 4: Show toast
    showToast('✓ Page highlights cleared');

    clearPageBtn.disabled = false;
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// BUTTON: CLEAR ALL PAGES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * When "Clear All Pages" is clicked:
 *   1. Ask the user to confirm
 *   2. Remove ALL TextMark data from Chrome storage
 *   3. Update the count display to 0
 *   4. Show a confirmation toast with how many pages were cleared
 */
clearAllBtn.addEventListener('click', () => {
  // Confirm before irreversible action
  const confirmed = window.confirm(
    'This will remove ALL highlights from every page you have visited.\n\nThis cannot be undone. Continue?'
  );
  if (!confirmed) return;

  clearAllBtn.disabled = true;

  // Read all storage to find TextMark keys
  chrome.storage.local.get(null, allData => {
    const tmKeys = Object.keys(allData).filter(k => k.startsWith('tm_highlights_'));
    const pageCount = tmKeys.length;

    if (tmKeys.length === 0) {
      showToast('No highlights to clear');
      clearAllBtn.disabled = false;
      return;
    }

    // Delete all TextMark storage keys at once
    chrome.storage.local.remove(tmKeys, () => {
      updateCountDisplay(0);
      showToast(`✓ Cleared ${pageCount} page${pageCount !== 1 ? 's' : ''}`);
      clearAllBtn.disabled = false;
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TOAST NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────────────────

/** Timer reference for auto-hiding the toast */
let toastTimer = null;

/**
 * Displays a brief toast notification at the bottom of the popup.
 * Automatically hides after `duration` milliseconds.
 *
 * @param {string} message  - Text to show
 * @param {number} duration - How long to show it (ms), default 2200
 */
function showToast(message, duration = 2200) {
  // Clear any existing toast timer
  if (toastTimer) clearTimeout(toastTimer);

  // Set the message and make it visible
  toastEl.textContent = message;
  toastEl.classList.add('visible');

  // Auto-hide after duration
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('visible');
  }, duration);
}
