// @ts-nocheck
(function () {
  'use strict';

  var config = window.__CONFIG__ || {};

  // DOM refs — views
  var inputView = document.getElementById('input-view');
  var resultView = document.getElementById('result-view');
  var generateForm = document.getElementById('generate-form');
  var queryInput = document.getElementById('query-input');
  var queryText = document.getElementById('query-text');

  // Settings
  var btnSettings = document.getElementById('btn-settings');
  var settingsModal = document.getElementById('settings-modal');

  // Box 1: Classification
  var boxCls = document.getElementById('box-classification');
  var clsSpinner = document.getElementById('cls-spinner');
  var clsCheck = document.getElementById('cls-check');
  var clsStatus = document.getElementById('cls-status');
  var clsDetails = document.getElementById('cls-details');
  var clsToggle = document.getElementById('cls-toggle');
  var clsReasoningWrap = document.getElementById('cls-reasoning-wrap');
  var clsThinking = document.getElementById('cls-thinking');
  var clsRawWrap = document.getElementById('cls-raw-wrap');
  var clsResponse = document.getElementById('cls-response');
  var clsNodes = document.getElementById('cls-nodes');

  // Box 2: Codegen
  var boxGen = document.getElementById('box-codegen');
  var genSpinner = document.getElementById('gen-spinner');
  var genCheck = document.getElementById('gen-check');
  var genStatus = document.getElementById('gen-status');
  var genDetails = document.getElementById('gen-details');
  var genToggle = document.getElementById('gen-toggle');
  var genThinking = document.getElementById('gen-thinking');
  var genCodeDetails = document.getElementById('gen-code-details');
  var genCodeToggle = document.getElementById('gen-code-toggle');
  var genCodeWrap = document.getElementById('gen-code-wrap');
  var genCode = document.getElementById('gen-code');

  // Box 3: Workflow
  var boxWf = document.getElementById('box-workflow');
  var wfSpinner = document.getElementById('wf-spinner');
  var wfCheck = document.getElementById('wf-check');
  var wfStatus = document.getElementById('wf-status');
  var wfContainer = document.getElementById('wf-container');

  // Actions & error
  var actionButtons = document.getElementById('action-buttons');
  var actionFeedback = document.getElementById('action-feedback');
  var errorContainer = document.getElementById('error-container');
  var errorText = document.getElementById('error-text');
  var btnDeploy = document.getElementById('btn-deploy');
  var btnDownload = document.getElementById('btn-download');
  var btnCopy = document.getElementById('btn-copy');
  var btnNew = document.getElementById('btn-new');

  // State
  var state = {
    eventSource: null,
    currentStage: null,
    streamedCode: '',
    classificationResponse: '',
    workflowJson: null,
    query: '',
  };

  function show(el) { el.classList.remove('hidden'); }
  function hide(el) { el.classList.add('hidden'); }

  // --- Settings ---
  var SETTINGS_KEY = 'fauxts_settings';
  var settingsDefaults = {
    cls_reasoning: 'low',
    gen_reasoning: 'low',
    gen_verbosity: 'low',
  };

  function loadSettings() {
    try {
      var saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
      return Object.assign({}, settingsDefaults, saved);
    } catch {
      return Object.assign({}, settingsDefaults);
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function applySettingsToUI(settings) {
    document.querySelectorAll('[data-setting]').forEach(function (el) {
      var key = el.getAttribute('data-setting');
      var val = el.getAttribute('data-value');
      el.checked = (settings[key] === val);
    });
  }

  function getSettingsFromUI() {
    var settings = {};
    document.querySelectorAll('[data-setting]:checked').forEach(function (el) {
      settings[el.getAttribute('data-setting')] = el.getAttribute('data-value');
    });
    return Object.assign({}, settingsDefaults, settings);
  }

  function getSettingsQueryString() {
    var settings = getSettingsFromUI();
    var params = [];
    for (var key in settings) {
      if (settings[key] !== settingsDefaults[key]) {
        params.push(key + '=' + encodeURIComponent(settings[key]));
      }
    }
    return params.length ? '&' + params.join('&') : '';
  }

  // Initialize settings from localStorage
  var currentSettings = loadSettings();
  applySettingsToUI(currentSettings);

  // Open settings modal
  btnSettings.addEventListener('click', function () {
    settingsModal.showModal();
  });

  // Save on change
  settingsModal.addEventListener('change', function () {
    saveSettings(getSettingsFromUI());
  });

  // --- Scroll tracking ---
  // Page-level auto-scroll: pauses when user scrolls up, resumes at bottom
  var autoScrollPage = true;
  var PAGE_THRESHOLD = 80;

  window.addEventListener('scroll', function () {
    autoScrollPage = (window.innerHeight + window.scrollY) >= (document.body.scrollHeight - PAGE_THRESHOLD);
  });

  function scrollPageToBottom() {
    if (autoScrollPage) {
      window.scrollTo(0, document.body.scrollHeight);
    }
  }

  // Element-level auto-scroll (for the TypeScript code box)
  var autoScrollCode = true;
  var EL_THRESHOLD = 30;

  genCodeWrap.addEventListener('scroll', function () {
    autoScrollCode = (genCodeWrap.scrollTop + genCodeWrap.clientHeight) >= (genCodeWrap.scrollHeight - EL_THRESHOLD);
  });

  function scrollCodeToBottom() {
    if (autoScrollCode) {
      genCodeWrap.scrollTop = genCodeWrap.scrollHeight;
    }
  }

  // --- Helpers ---
  function markBoxDone(spinner, check, statusEl, text) {
    hide(spinner);
    show(check);
    statusEl.textContent = text;
  }

  function resetState() {
    if (state.eventSource) {
      state.eventSource.close();
    }
    state = {
      eventSource: null,
      currentStage: null,
      streamedCode: '',
      classificationResponse: '',
      workflowJson: null,
      query: '',
    };
    // Reset box 1
    hide(boxCls);
    show(clsSpinner);
    hide(clsCheck);
    clsStatus.textContent = 'Classifying nodes\u2026';
    hide(clsDetails);
    clsToggle.checked = false;
    hide(clsReasoningWrap);
    clsThinking.textContent = '';
    hide(clsRawWrap);
    clsResponse.textContent = '';
    clsNodes.innerHTML = '';
    // Reset box 2
    hide(boxGen);
    show(genSpinner);
    hide(genCheck);
    genStatus.textContent = 'Generating TypeScript\u2026';
    hide(genDetails);
    genToggle.checked = false;
    genThinking.textContent = '';
    hide(genCodeDetails);
    genCodeToggle.checked = false;
    genCode.textContent = '';
    // Reset box 3
    hide(boxWf);
    show(wfSpinner);
    hide(wfCheck);
    wfStatus.textContent = 'Building workflow\u2026';
    wfContainer.innerHTML = '';
    // Actions & error
    hide(actionButtons);
    actionFeedback.textContent = '';
    hide(errorContainer);
  }

  function showInputView() {
    resetState();
    show(inputView);
    hide(resultView);
    queryInput.value = '';
    queryInput.focus();
  }

  function showResultView() {
    hide(inputView);
    show(resultView);
    autoScrollPage = true;
    autoScrollCode = true;
    history.pushState({ view: 'result' }, '');
  }

  function showError(message) {
    show(errorContainer);
    errorText.textContent = message;
  }

  function showErrorHtml(html) {
    show(errorContainer);
    errorText.innerHTML = html;
  }

  function escapeHtml(text) {
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function feedback(text) {
    actionFeedback.textContent = text;
    setTimeout(function () {
      if (actionFeedback.textContent === text) {
        actionFeedback.textContent = '';
      }
    }, 3000);
  }

  function renderNodes(nodes) {
    clsNodes.innerHTML = '';
    nodes.forEach(function (name) {
      var badge = document.createElement('span');
      badge.className = 'badge badge-outline badge-sm';
      badge.textContent = name;
      clsNodes.appendChild(badge);
    });
  }

  function startGeneration(query) {
    resetState();
    showResultView();
    state.query = query;
    queryText.textContent = query;

    var es = new EventSource('/api/generate?query=' + encodeURIComponent(query) + getSettingsQueryString());
    state.eventSource = es;

    es.addEventListener('stage', function (e) {
      var data = JSON.parse(e.data);

      if (data.status === 'start') {
        state.currentStage = data.stage;

        var settings = getSettingsFromUI();
        if (data.stage === 'classification') {
          show(boxCls);
          if (settings.cls_reasoning !== 'none') {
            show(clsDetails);
            show(clsReasoningWrap);
            clsToggle.checked = true;
          }
        } else if (data.stage === 'codegen') {
          show(boxGen);
          state.streamedCode = '';
          genCode.textContent = '';
          autoScrollCode = true;
          if (settings.gen_reasoning !== 'none') {
            show(genDetails);
            genToggle.checked = true;
          }
        } else if (data.stage === 'mapping') {
          show(boxWf);
        }
        scrollPageToBottom();
      } else if (data.status === 'complete') {
        if (data.stage === 'classification') {
          markBoxDone(clsSpinner, clsCheck, clsStatus, 'Node Selection');
          if (clsThinking.textContent || clsResponse.textContent) {
            show(clsDetails);
          }
          if (Array.isArray(data.data)) {
            renderNodes(data.data);
          }
          scrollPageToBottom();
        } else if (data.stage === 'codegen') {
          markBoxDone(genSpinner, genCheck, genStatus, 'TypeScript');
          if (genThinking.textContent) {
            show(genDetails);
          }
          if (genCode.textContent) {
            show(genCodeDetails);
          }
        } else if (data.stage === 'mapping') {
          markBoxDone(wfSpinner, wfCheck, wfStatus, 'Workflow');
        }
      } else if (data.status === 'error') {
        // Handle validation errors with detailed formatting
        if (data.stage === 'validation' && Array.isArray(data.data)) {
          var errorHtml = '<strong>Validation Failed:</strong><ul class="list-disc list-inside mt-2">';
          data.data.forEach(function (err) {
            var lineInfo = err.line ? 'Line ' + err.line + ': ' : '';
            var typeLabel = err.type === 'type-error' ? '🔴 Type Error' : '🟡 ' + err.type;
            errorHtml += '<li><code>' + lineInfo + '</code>' + typeLabel + ' - ' + escapeHtml(err.message) + '</li>';
          });
          errorHtml += '</ul>';
          showErrorHtml(errorHtml);
        }
      }
    });

    es.addEventListener('thinking-chunk', function (e) {
      var data = JSON.parse(e.data);

      if (state.currentStage === 'classification') {
        if (!clsThinking.textContent) {
          show(clsDetails);
          show(clsReasoningWrap);
          clsToggle.checked = true;
        }
        clsThinking.textContent += data.text;
        var pre = clsThinking.parentElement;
        pre.scrollTop = pre.scrollHeight;
        scrollPageToBottom();
      } else if (state.currentStage === 'codegen') {
        if (!genThinking.textContent) {
          show(genDetails);
          genToggle.checked = true;
        }
        genThinking.textContent += data.text;
        var pre = genThinking.parentElement;
        pre.scrollTop = pre.scrollHeight;
        scrollPageToBottom();
      }
    });

    es.addEventListener('llm-chunk', function (e) {
      var data = JSON.parse(e.data);

      if (state.currentStage === 'classification') {
        state.classificationResponse += data.text;
        show(clsRawWrap);
        clsResponse.textContent = state.classificationResponse;
      } else if (state.currentStage === 'codegen') {
        state.streamedCode += data.text;
        if (!genCodeToggle.checked) {
          show(genCodeDetails);
          genCodeToggle.checked = true;
        }
        genCode.textContent = state.streamedCode;
        scrollCodeToBottom();
        scrollPageToBottom();
      }
    });

    es.addEventListener('typescript', function (e) {
      var data = JSON.parse(e.data);
      genCode.textContent = data.code;
      state.streamedCode = data.code;
      show(genCodeDetails);
      genCodeToggle.checked = true;
    });

    es.addEventListener('workflow', function (e) {
      var data = JSON.parse(e.data);
      state.workflowJson = data.json;

      var demo = document.createElement('n8n-demo');
      demo.setAttribute('workflow', JSON.stringify(data.json));
      demo.setAttribute('tidyup', 'true');
      wfContainer.innerHTML = '';
      wfContainer.appendChild(demo);
      scrollPageToBottom();
    });

    es.addEventListener('done', function () {
      es.close();
      state.eventSource = null;
      show(actionButtons);
    });

    es.addEventListener('error', function (e) {
      if (e.data) {
        var data = JSON.parse(e.data);
        showError(data.message);
      }
      es.close();
      state.eventSource = null;
    });

    es.onerror = function () {
      if (es.readyState === EventSource.CLOSED) return;
      es.close();
      state.eventSource = null;
      if (!state.workflowJson) {
        showError('Connection lost. Please try again.');
      }
    };
  }

  // Submit on Enter (without Shift)
  queryInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      generateForm.requestSubmit();
    }
  });

  generateForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var query = queryInput.value.trim();
    if (!query) return;
    startGeneration(query);
  });

  if (btnDeploy) {
    btnDeploy.addEventListener('click', async function () {
      if (!state.workflowJson) return;
      btnDeploy.classList.add('loading');
      feedback('');
      try {
        var res = await fetch('/api/deploy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            json: state.workflowJson,
            name: 'AI: ' + state.query.slice(0, 50),
          }),
        });
        var data = await res.json();
        if (data.success) {
          feedback('Deployed! Workflow ID: ' + data.workflow.id);
        } else {
          feedback('Deploy failed: ' + data.error);
        }
      } catch (err) {
        feedback('Deploy failed: ' + err.message);
      } finally {
        btnDeploy.classList.remove('loading');
      }
    });
  }

  btnDownload.addEventListener('click', function () {
    if (!state.workflowJson) return;
    var blob = new Blob([JSON.stringify(state.workflowJson, null, 2)], {
      type: 'application/json',
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'workflow.json';
    a.click();
    URL.revokeObjectURL(url);
    feedback('Downloaded!');
  });

  btnCopy.addEventListener('click', async function () {
    if (!state.workflowJson) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(state.workflowJson, null, 2));
      feedback('Copied to clipboard!');
    } catch {
      feedback('Copy failed. Check clipboard permissions.');
    }
  });

  btnNew.addEventListener('click', function () {
    showInputView();
    history.pushState({ view: 'input' }, '');
  });

  window.addEventListener('popstate', function () {
    if (!resultView.classList.contains('hidden')) {
      showInputView();
    }
  });
})();
