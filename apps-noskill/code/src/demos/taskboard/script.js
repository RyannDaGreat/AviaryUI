/*
 * Task Board - a Kanban demo (plain JS, no dependencies).
 *
 * Features:
 *  - Add tasks (title + tag + priority) through a form
 *  - Move cards between To do / Doing / Done with HTML5 drag & drop,
 *    or with keyboard-accessible arrow buttons (also Alt+Left / Alt+Right on a focused card)
 *  - Delete tasks, inline-edit titles via double click (Enter saves, Esc cancels)
 *  - Filter by tag and free-text search
 *  - Per-column counts, done-percentage progress bar, empty states, "Clear done"
 *
 * State lives in the `tasks` array (seeded from SEED_TASKS in data.js). The array order
 * is the display order within each column. Persistence is intentionally omitted because the
 * sandboxed iframe has no storage access.
 */
(function () {
  'use strict';

  var STATUSES = ['todo', 'doing', 'done'];
  var LABELS = { todo: 'To do', doing: 'Doing', done: 'Done' };
  var PRIO_LABEL = { low: 'Low', med: 'Medium', high: 'High' };
  var EMPTY_MSG = {
    todo: 'Nothing queued. Add a task above!',
    doing: 'Nothing in progress. Drag a card here.',
    done: 'No finished tasks yet.'
  };

  var tasks = SEED_TASKS.map(function (t) { return Object.assign({}, t); });
  var nextId = tasks.reduce(function (m, t) { return Math.max(m, t.id); }, 0) + 1;
  var filters = { tag: 'all', text: '' };
  var dragId = null;
  var editingId = null;
  var focusRestore = null; // { id, action } to restore focus after re-render

  var lists = {};
  var counts = {};
  STATUSES.forEach(function (s) {
    lists[s] = document.getElementById('list-' + s);
    counts[s] = document.getElementById('count-' + s);
  });
  var progressFill = document.getElementById('progress-fill');
  var progressText = document.getElementById('progress-text');
  var progressBar = document.getElementById('progress');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function matches(t) {
    if (filters.tag !== 'all' && t.tag !== filters.tag) return false;
    if (filters.text && t.title.toLowerCase().indexOf(filters.text) === -1) return false;
    return true;
  }

  function findTask(id) {
    for (var i = 0; i < tasks.length; i++) if (tasks[i].id === id) return tasks[i];
    return null;
  }

  function iconButton(label, glyph, action, disabled, extra) {
    var b = el('button', 'icon-btn' + (extra ? ' ' + extra : ''), glyph);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.dataset.action = action;
    b.disabled = !!disabled;
    return b;
  }

  function buildCard(t) {
    var idx = STATUSES.indexOf(t.status);
    var card = el('article', 'card' + (t.status === 'done' ? ' is-done' : ''));
    card.draggable = editingId !== t.id;
    card.tabIndex = 0;
    card.dataset.id = t.id;
    card.dataset.priority = t.priority;

    if (editingId === t.id) {
      var input = el('input', 'edit-input');
      input.type = 'text';
      input.value = t.title;
      input.maxLength = 80;
      input.setAttribute('aria-label', 'Edit title');
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { commitEdit(t.id, input.value); }
        else if (e.key === 'Escape') { editingId = null; render(); }
        e.stopPropagation();
      });
      input.addEventListener('blur', function () {
        if (editingId === t.id) commitEdit(t.id, input.value);
      });
      card.appendChild(input);
      setTimeout(function () { input.focus(); input.select(); }, 0);
    } else {
      var title = el('div', 'title', t.title);
      title.title = 'Double-click to edit';
      title.addEventListener('dblclick', function () { editingId = t.id; render(); });
      card.appendChild(title);
    }

    var meta = el('div', 'meta');
    meta.appendChild(el('span', 'chip ' + t.tag, t.tag));
    meta.appendChild(el('span', 'prio-label', PRIO_LABEL[t.priority] + ' priority'));
    var actions = el('div', 'actions');
    actions.appendChild(iconButton('Move to ' + (LABELS[STATUSES[idx - 1]] || ''), '\u2190', 'left', idx === 0));
    actions.appendChild(iconButton('Move to ' + (LABELS[STATUSES[idx + 1]] || ''), '\u2192', 'right', idx === STATUSES.length - 1));
    actions.appendChild(iconButton('Delete task', '\u00d7', 'delete', false, 'del'));
    meta.appendChild(actions);
    card.appendChild(meta);

    card.addEventListener('dragstart', function (e) {
      dragId = t.id;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(t.id)); } catch (err) { /* ignore */ }
    });
    card.addEventListener('dragend', function () {
      dragId = null;
      card.classList.remove('dragging');
      clearOver();
    });
    card.addEventListener('keydown', function (e) {
      if (e.target !== card || !e.altKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); moveTask(t.id, -1, 'card'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); moveTask(t.id, 1, 'card'); }
    });
    return card;
  }

  function render() {
    var total = tasks.length;
    var done = tasks.filter(function (t) { return t.status === 'done'; }).length;

    STATUSES.forEach(function (s) {
      var list = lists[s];
      list.textContent = '';
      var inStatus = tasks.filter(function (t) { return t.status === s; });
      var visible = inStatus.filter(matches);
      visible.forEach(function (t) { list.appendChild(buildCard(t)); });
      if (!visible.length) {
        var hidden = inStatus.length > 0;
        list.appendChild(el('div', 'empty', hidden ?'No tasks match your filters.' : EMPTY_MSG[s]));
      }
      counts[s].textContent = countLabel(inStatus, visible);
    });

    var pct = total ? Math.round(done / total * 100) : 0;
    progressFill.style.width = pct + '%';
    progressText.textContent = pct + '% (' + done + '/' + total + ')';
    progressBar.setAttribute('aria-valuenow', pct);

    if (focusRestore) {
      var sel = '.card[data-id="' + focusRestore.id + '"]';
      var card = document.querySelector(sel);
      if (card) {
        var target = focusRestore.action === 'card' ? card : card.querySelector('[data-action="' + focusRestore.action + '"]:not(:disabled)');
        (target || card).focus();
      }
      focusRestore = null;
    }
  }

  // Show "visible/total" in the count badge only while a filter hides cards.
  function countLabel(all, visible) {
    return all.length === visible.length ? String(all.length) : visible.length + '/' + all.length;
  }

  function commitEdit(id, value) {
    var t = findTask(id);
    var v = value.trim();
    editingId = null;
    if (t && v) t.title = v;
    focusRestore = { id: id, action: 'card' };
    render();
  }

  function setStatus(id, status, beforeId) {
    var t = findTask(id);
    if (!t) return;
    tasks.splice(tasks.indexOf(t), 1);
    t.status = status;
    var at = beforeId != null ? tasks.indexOf(findTask(beforeId)) : -1;
    if (at === -1) tasks.push(t); else tasks.splice(at, 0, t);
  }

  function moveTask(id, dir, focusAction) {
    var t = findTask(id);
    var next = STATUSES[STATUSES.indexOf(t.status) + dir];
    if (!next) return;
    setStatus(id, next);
    focusRestore = { id: id, action: focusAction };
    render();
  }

  // --- drag & drop on the columns ---
  function clearOver() {
    STATUSES.forEach(function (s) { lists[s].classList.remove('over'); });
  }

  function cardAfterPointer(list, y) {
    var cards = Array.prototype.slice.call(list.querySelectorAll('.card:not(.dragging)'));
    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return Number(cards[i].dataset.id);
    }
    return null;
  }

  STATUSES.forEach(function (s) {
    var list = lists[s];
    list.addEventListener('dragover', function (e) {
      if (dragId == null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clearOver();
      list.classList.add('over');
    });
    list.addEventListener('dragleave', function (e) {
      if (!list.contains(e.relatedTarget)) list.classList.remove('over');
    });
    list.addEventListener('drop', function (e) {
      e.preventDefault();
      if (dragId == null) return;
      var before = cardAfterPointer(list, e.clientY);
      setStatus(dragId, s, before);
      dragId = null;
      clearOver();
      render();
    });
  });

  // --- card button actions (delegated) ---
  document.getElementById('board').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var card = btn.closest('.card');
    var id = Number(card.dataset.id);
    var action = btn.dataset.action;
    if (action === 'left') moveTask(id, -1, 'right');
    else if (action === 'right') moveTask(id, 1, 'left');
    else if (action === 'delete') {
      var next = card.nextElementSibling || card.previousElementSibling;
      tasks = tasks.filter(function (t) { return t.id !== id; });
      focusRestore = next && next.dataset.id ? { id: Number(next.dataset.id), action: 'card' } : null;
      render();
    }
  });

  // --- form, filters, clear done ---
  document.getElementById('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = document.getElementById('new-title');
    var title = input.value.trim();
    if (!title) return;
    tasks.push({
      id: nextId++,
      title: title,
      tag: document.getElementById('new-tag').value,
      priority: document.getElementById('new-priority').value,
      status: 'todo'
    });
    input.value = '';
    input.focus();
    render();
  });

  document.getElementById('search').addEventListener('input', function (e) {
    filters.text = e.target.value.trim().toLowerCase();
    render();
  });
  document.getElementById('filter-tag').addEventListener('change', function (e) {
    filters.tag = e.target.value;
    render();
  });
  document.getElementById('clear-done').addEventListener('click', function () {
    var n = tasks.filter(function (t) { return t.status === 'done'; }).length;
    if (!n) return;
    if (window.confirm('Remove ' + n + ' completed task' + (n > 1 ? 's' : '') + '?')) {
      tasks = tasks.filter(function (t) { return t.status !== 'done'; });
      render();
    }
  });

  render();
})();
