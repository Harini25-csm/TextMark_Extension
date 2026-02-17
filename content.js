/**
 * content.js — TextMark Web Highlighter
 * Injected automatically into every webpage.
 */

console.log('[TextMark] ✓ Script loaded on:', window.location.href);

// ─── Config ───────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'tm_' + window.location.href;

const COLORS = [
  { id: 'yellow', label: 'Yellow', bg: '#FFE566', fg: '#6B5600' },
  { id: 'green',  label: 'Green',  bg: '#B4F0B4', fg: '#1A5C1A' },
  { id: 'blue',   label: 'Blue',   bg: '#B0D8F5', fg: '#0A3D6B' },
  { id: 'pink',   label: 'Pink',   bg: '#F9C4D8', fg: '#7A1040' },
];

// ─── State ────────────────────────────────────────────────────────────────────

let floatBtn     = null;
let toolbar      = null;
let savedRange   = null;
let toolbarShown = false;

// ─── Boot ─────────────────────────────────────────────────────────────────────

function init() {
  // Don't run twice
  if (document.getElementById('tm-float-btn')) return;

  createButton();
  createToolbar();
  bindEvents();
  restoreAll();
  console.log('[TextMark] ✓ Ready — select any text to highlight it');
}

// ─── Create floating button ───────────────────────────────────────────────────

function createButton() {
  floatBtn = document.createElement('div');
  floatBtn.id = 'tm-float-btn';
  floatBtn.title = 'Highlight text';
  floatBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"
    viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
    stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>
  </svg>`;

  // mousedown not click — so we can preventDefault before selection is lost
  floatBtn.addEventListener('mousedown', function(e) {
    e.preventDefault(); // ← keeps text selected
    e.stopPropagation();
    toggleToolbar();
  });

  document.body.appendChild(floatBtn);
  console.log('[TextMark] ✓ Button appended to body');
}

// ─── Create color toolbar ─────────────────────────────────────────────────────

function createToolbar() {
  toolbar = document.createElement('div');
  toolbar.id = 'tm-toolbar';

  const lbl = document.createElement('span');
  lbl.className = 'tm-toolbar-label';
  lbl.textContent = 'Highlight';
  toolbar.appendChild(lbl);

  const row = document.createElement('div');
  row.className = 'tm-swatch-row';

  // Color swatches
  COLORS.forEach(function(c) {
    const sw = document.createElement('button');
    sw.className = 'tm-swatch';
    sw.title = c.label;
    sw.style.backgroundColor = c.bg;
    sw.dataset.bg = c.bg;
    sw.dataset.fg = c.fg;
    sw.dataset.id = c.id;

    sw.addEventListener('mousedown', function(e) {
      e.preventDefault();
      e.stopPropagation();
      applyHighlight(c.bg, c.fg, c.id);
      hideAll();
    });

    row.appendChild(sw);
  });

  // Eraser button
  const eraser = document.createElement('button');
  eraser.className = 'tm-eraser';
  eraser.title = 'Remove highlight';
  eraser.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"
    viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
    stroke-linecap="round" stroke-linejoin="round">
    <path d="M20 20H7L3 16l10-10 7 7-1.5 1.5"/>
    <path d="M6.5 17.5l5-5"/>
  </svg>`;

  eraser.addEventListener('mousedown', function(e) {
    e.preventDefault();
    e.stopPropagation();
    eraseHighlight();
    hideAll();
  });

  row.appendChild(eraser);
  toolbar.appendChild(row);
  document.body.appendChild(toolbar);
  console.log('[TextMark] ✓ Toolbar appended to body');
}

// ─── Bind events ──────────────────────────────────────────────────────────────

function bindEvents() {
  // mouseup = user finished selecting text
  document.addEventListener('mouseup', function(e) {
    // If they clicked our UI, do nothing here
    if (isOurs(e.target)) return;

    // Wait a tick for selection to finalize
    setTimeout(function() {
      var sel = window.getSelection();
      var txt = sel ? sel.toString().trim() : '';

      if (txt.length > 0) {
        try {
          savedRange = sel.getRangeAt(0).cloneRange();
          showButton();
          console.log('[TextMark] Selected:', txt.substring(0, 50));
        } catch(err) {
          hideAll();
        }
      } else {
        hideAll();
      }
    }, 20);
  });

  // mousedown outside our UI = close everything
  document.addEventListener('mousedown', function(e) {
    if (!isOurs(e.target)) {
      hideAll();
    }
  });

  // Escape key closes UI
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') hideAll();
  });

  // Reposition on scroll
  window.addEventListener('scroll', function() {
    if (floatBtn.style.display !== 'none' && savedRange) {
      placeButton();
      if (toolbarShown) placeToolbar();
    }
  }, true);

  // Messages from popup
  chrome.runtime.onMessage.addListener(function(msg, sender, reply) {
    if (msg.action === 'removeAllHighlightsFromDOM') {
      removeAllFromDOM();
      reply({ success: true });
    }
    return true;
  });
}

// ─── Show / Hide ──────────────────────────────────────────────────────────────

function showButton() {
  placeButton();

  // Two-step: set display first, then animate in next frame
  floatBtn.style.display   = 'flex';  // makes it exist in layout
  floatBtn.style.opacity   = '0';
  floatBtn.style.transform = 'scale(0.6)';

  requestAnimationFrame(function() {
    floatBtn.style.opacity   = '1';
    floatBtn.style.transform = 'scale(1)';
  });
}

function placeButton() {
  if (!savedRange) return;

  var rect = savedRange.getBoundingClientRect();
  var sx   = window.scrollX || window.pageXOffset;
  var sy   = window.scrollY || window.pageYOffset;

  // Position above and right of the selected text
  var left = rect.right  + sx - 38;
  var top  = rect.top    + sy - 50;

  // Keep on screen
  left = Math.max(8, Math.min(left, document.documentElement.scrollWidth - 46));
  top  = Math.max(sy + 8, top);

  floatBtn.style.left = left + 'px';
  floatBtn.style.top  = top  + 'px';
}

function toggleToolbar() {
  if (toolbarShown) {
    toolbar.style.opacity   = '0';
    toolbar.style.transform = 'scale(0.9) translateY(4px)';
    setTimeout(function() { toolbar.style.display = 'none'; }, 150);
    toolbarShown = false;
  } else {
    placeToolbar();
    toolbar.style.display   = 'flex';
    toolbar.style.opacity   = '0';
    toolbar.style.transform = 'scale(0.9) translateY(6px)';

    requestAnimationFrame(function() {
      toolbar.style.opacity   = '1';
      toolbar.style.transform = 'scale(1) translateY(0)';
    });

    toolbarShown = true;
  }
}

function placeToolbar() {
  var br   = floatBtn.getBoundingClientRect();
  var sx   = window.scrollX || window.pageXOffset;
  var sy   = window.scrollY || window.pageYOffset;

  var left = br.left + sx - 80;
  var top  = br.top  + sy - 78;

  left = Math.max(8, Math.min(left, document.documentElement.scrollWidth - 220));
  top  = Math.max(sy + 8, top);

  toolbar.style.left = left + 'px';
  toolbar.style.top  = top  + 'px';
}

function hideAll() {
  floatBtn.style.opacity   = '0';
  floatBtn.style.transform = 'scale(0.7)';
  setTimeout(function() { floatBtn.style.display = 'none'; }, 150);

  toolbar.style.opacity   = '0';
  toolbar.style.transform = 'scale(0.9) translateY(4px)';
  setTimeout(function() { toolbar.style.display = 'none'; }, 150);

  toolbarShown = false;
}

// ─── Apply highlight ──────────────────────────────────────────────────────────

function applyHighlight(bg, fg, colorId) {
  if (!savedRange) return;

  var id   = 'tm_' + Date.now() + '_' + Math.random().toString(36).slice(2,8);
  var mark = document.createElement('mark');
  mark.className             = 'tm-highlight';
  mark.dataset.tmId          = id;
  mark.dataset.colorId       = colorId;
  mark.style.backgroundColor = bg;
  mark.style.color           = fg;

  try {
    savedRange.surroundContents(mark);
  } catch(e) {
    // Multi-element selection fallback
    var frag = savedRange.extractContents();
    mark.appendChild(frag);
    savedRange.insertNode(mark);
  }

  var sel = window.getSelection();
  if (sel) sel.removeAllRanges();

  saveOne(mark);
  console.log('[TextMark] ✓ Applied', colorId, 'highlight');
}

// ─── Erase highlight ──────────────────────────────────────────────────────────

function eraseHighlight() {
  if (!savedRange) return;

  document.querySelectorAll('mark.tm-highlight').forEach(function(mark) {
    if (savedRange.intersectsNode(mark)) {
      var p = mark.parentNode;
      while (mark.firstChild) p.insertBefore(mark.firstChild, mark);
      p.removeChild(mark);
      p.normalize();
      deleteOne(mark.dataset.tmId);
    }
  });
}

function removeAllFromDOM() {
  document.querySelectorAll('mark.tm-highlight').forEach(function(mark) {
    var p = mark.parentNode;
    while (mark.firstChild) p.insertBefore(mark.firstChild, mark);
    p.removeChild(mark);
    p.normalize();
  });
  hideAll();
}

// ─── Storage: save ────────────────────────────────────────────────────────────

function saveOne(mark) {
  var item = {
    id:    mark.dataset.tmId,
    text:  mark.textContent,
    bg:    mark.style.backgroundColor,
    fg:    mark.style.color,
    cid:   mark.dataset.colorId,
    xpath: getXPath(mark),
    ts:    Date.now()
  };

  chrome.storage.local.get([STORAGE_KEY], function(r) {
    var list = r[STORAGE_KEY] || [];
    list.push(item);
    chrome.storage.local.set({ [STORAGE_KEY]: list });
    console.log('[TextMark] Saved. Total highlights on page:', list.length);
  });
}

function deleteOne(id) {
  chrome.storage.local.get([STORAGE_KEY], function(r) {
    var list = (r[STORAGE_KEY] || []).filter(function(h) { return h.id !== id; });
    chrome.storage.local.set({ [STORAGE_KEY]: list });
  });
}

// ─── Storage: restore ─────────────────────────────────────────────────────────

function restoreAll() {
  chrome.storage.local.get([STORAGE_KEY], function(r) {
    var list = r[STORAGE_KEY] || [];
    if (!list.length) return;

    console.log('[TextMark] Restoring', list.length, 'highlight(s)...');

    setTimeout(function() {
      list.forEach(function(h) {
        try { restoreOne(h); } catch(e) { /* page changed */ }
      });
    }, 500);
  });
}

function restoreOne(h) {
  var anchor = resolveXPath(h.xpath);
  var root   = (anchor && anchor.parentElement) ? anchor.parentElement : document.body;

  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  var node;

  while ((node = walker.nextNode())) {
    var idx = node.textContent.indexOf(h.text);
    if (idx === -1) continue;

    var range = document.createRange();
    range.setStart(node, idx);
    range.setEnd(node, idx + h.text.length);

    var mark = document.createElement('mark');
    mark.className             = 'tm-highlight';
    mark.dataset.tmId          = h.id;
    mark.dataset.colorId       = h.cid;
    mark.style.backgroundColor = h.bg;
    mark.style.color           = h.fg;

    try {
      range.surroundContents(mark);
    } catch(e) {
      var frag = range.extractContents();
      mark.appendChild(frag);
      range.insertNode(mark);
    }

    break;
  }
}

// ─── XPath helpers ────────────────────────────────────────────────────────────

function getXPath(el) {
  var parts = [];
  var node  = el;

  while (node && node.nodeType === 1) {
    var idx = 1, sib = node.previousSibling;
    while (sib) {
      if (sib.nodeType === 1 && sib.nodeName === node.nodeName) idx++;
      sib = sib.previousSibling;
    }
    parts.unshift(node.nodeName.toLowerCase() + (idx > 1 ? '[' + idx + ']' : ''));
    node = node.parentNode;
  }

  return '/' + parts.join('/');
}

function resolveXPath(xpath) {
  try {
    return document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  } catch(e) {
    return null;
  }
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function isOurs(node) {
  if (!node) return false;
  return floatBtn.contains(node) || node === floatBtn ||
         toolbar.contains(node)  || node === toolbar;
}

// ─── Start ────────────────────────────────────────────────────────────────────

init();
