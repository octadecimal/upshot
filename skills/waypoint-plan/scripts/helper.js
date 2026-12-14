// Preview page helper: keeps a WebSocket to the preview server, reloads on
// new screens, records choices, and drives the selection styles. It touches
// only window, document, WebSocket, setTimeout, clearTimeout, Date, and JSON.
(function () {
  'use strict';

  var MIN_RECONNECT_MS = 500;
  var MAX_RECONNECT_MS = 30000;
  var TOMBSTONE_AFTER_MS = 15000;
  var SESSION_KEY_NAME = 'waypoint-preview-session-key';

  function nextReconnectDelay(currentMs, maxMs) {
    return Math.min(currentMs * 2, maxMs);
  }

  // Under Node (tests) expose the timing rules; in a page `module` is absent.
  var hasModule = typeof module === 'object' && module !== null && Boolean(module.exports);
  if (hasModule) {
    module.exports = {
      nextReconnectDelay: nextReconnectDelay,
      MIN_RECONNECT_MS: MIN_RECONNECT_MS,
      MAX_RECONNECT_MS: MAX_RECONNECT_MS,
      TOMBSTONE_AFTER_MS: TOMBSTONE_AFTER_MS
    };
  }
  var inBrowser = typeof window !== 'undefined';
  if (!inBrowser) return;

  var sessionKey = readSessionKey();
  var socket = null;
  var retryDelayMs = MIN_RECONNECT_MS;
  var retryTimer = null;
  var outageStartedAt = null;
  var pausedShown = false;
  var pending = [];

  function readSessionKey() {
    try {
      return window.sessionStorage.getItem(SESSION_KEY_NAME) || null;
    } catch (error) {
      return null;
    }
  }

  function keyedPath() {
    return '/?key=' + encodeURIComponent(sessionKey);
  }

  function socketUrl() {
    var scheme = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
    return scheme + window.location.host + (sessionKey ? keyedPath() : '');
  }

  // ---- status and paused overlay

  function showStatus(text, color) {
    var element = document.querySelector('.status');
    if (!element) return;
    element.textContent = text;
    element.style.setProperty('--status-color', color);
  }

  function showPausedOverlay() {
    if (pausedShown) return;
    pausedShown = true;
    var overlay = document.createElement('div');
    overlay.id = 'waypoint-preview-paused';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483647',
      'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
      'gap:12px', 'padding:24px', 'text-align:center',
      'background:rgba(12,14,18,0.86)', 'color:#f3f4f6',
      'font:16px/1.5 system-ui,sans-serif'
    ].join(';');
    var heading = document.createElement('h2');
    heading.textContent = 'Preview paused';
    var message = document.createElement('p');
    message.textContent = 'Ask your coding agent to restart this preview. '
      + 'This page reconnects automatically once it is back.';
    overlay.appendChild(heading);
    overlay.appendChild(message);
    document.body.appendChild(overlay);
  }

  // ---- connection

  function reloadForRecovery() {
    if (sessionKey) window.location.replace(keyedPath());
    else window.location.reload();
  }

  function handleOpen() {
    retryDelayMs = MIN_RECONNECT_MS;
    outageStartedAt = null;
    showStatus('Connected', 'var(--success)');
    var queued = pending;
    pending = [];
    for (var i = 0; i < queued.length; i += 1) socket.send(JSON.stringify(queued[i]));
    if (pausedShown) reloadForRecovery();
  }

  function handleMessage(message) {
    var data;
    try {
      data = JSON.parse(message.data);
    } catch (error) {
      return;
    }
    if (data && data.type === 'reload') window.location.reload();
  }

  function handleClose() {
    if (outageStartedAt === null) outageStartedAt = Date.now();
    if (Date.now() - outageStartedAt >= TOMBSTONE_AFTER_MS) {
      showStatus('Disconnected', 'var(--error)');
      showPausedOverlay();
    } else {
      showStatus('Reconnecting…', 'var(--warning)');
    }
    retryTimer = setTimeout(connect, retryDelayMs);
    retryDelayMs = nextReconnectDelay(retryDelayMs, MAX_RECONNECT_MS);
  }

  function handleError() {
    try {
      socket.close();
    } catch (error) {
      // The close event still follows; nothing else to do.
    }
  }

  function connect() {
    clearTimeout(retryTimer);
    retryTimer = null;
    socket = new WebSocket(socketUrl());
    socket.onopen = handleOpen;
    socket.onmessage = handleMessage;
    socket.onclose = handleClose;
    socket.onerror = handleError;
  }

  // ---- events

  function sendEvent(event) {
    var stamped = Object.assign({}, event, { timestamp: Date.now() });
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(stamped));
    else pending.push(stamped);
  }

  document.addEventListener('click', function (clickEvent) {
    var target = clickEvent.target;
    var chosen = target && typeof target.closest === 'function' ? target.closest('[data-choice]') : null;
    if (!chosen) return;
    sendEvent({
      type: 'click',
      text: (chosen.textContent || '').trim(),
      choice: chosen.getAttribute('data-choice'),
      id: chosen.id || null
    });
  });

  // ---- selection

  function setSelected(element, selected) {
    if (selected) element.classList.add('selected');
    else element.classList.remove('selected');
    if (typeof element.setAttribute === 'function') {
      element.setAttribute('aria-pressed', selected ? 'true' : 'false');
    }
  }

  window.selectedChoice = null;

  window.toggleSelect = function (element) {
    var group = element.closest('.options') || element.closest('.cards');
    if (!group) {
      setSelected(element, true);
    } else if (group.dataset && group.dataset.multiselect !== undefined) {
      setSelected(element, !element.classList.contains('selected'));
    } else {
      var members = group.querySelectorAll('.option, .card');
      for (var i = 0; i < members.length; i += 1) setSelected(members[i], false);
      setSelected(element, true);
    }
    var choice = element.dataset ? element.dataset.choice : undefined;
    window.selectedChoice = choice === undefined ? null : choice;
  };

  // ---- API for full documents

  window.waypointPreview = {
    send: sendEvent,
    choice: function (choice, metadata) {
      sendEvent(Object.assign({}, metadata || {}, { type: 'choice', choice: choice }));
    }
  };

  showStatus('Connecting…', 'var(--text-tertiary)');
  connect();
}());
