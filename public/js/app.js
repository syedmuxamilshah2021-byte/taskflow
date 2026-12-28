/* TaskFlow - page logic */
(function () {
  const { api, store, toast, esc, handleForm, fmtDate, statCards, auth, isoDate } = window.App;
  const ORDER = ['todo', 'doing', 'done'];
  const PRIO_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };
  const PRIO_CLASS = { high: 'badge-red', medium: 'badge-yellow', low: 'badge-green' };

  function initDashboard() {
    if (!auth.require()) return;
    const user = auth.user() || {};
    document.getElementById('boardTitle').textContent = `${(user.name || 'My').split(' ')[0]}'s Board`;
    const board = document.getElementById('board');
    const search = document.getElementById('tSearch');
    const prio = document.getElementById('tPriority');
    const modal = document.getElementById('taskModal');
    const form = document.getElementById('taskForm');
    const delBtn = document.getElementById('deleteTask');
    let tasks = [];

    const today = isoDate(new Date());

    function card(t) {
      const idx = ORDER.indexOf(t.status);
      const overdue = t.status !== 'done' && t.dueDate && t.dueDate < today;
      return `
        <article class="task${overdue ? ' overdue' : ''} prio-${t.priority}" draggable="true" data-id="${esc(t.id)}">
          <div class="task-top"><span class="badge ${PRIO_CLASS[t.priority]}">${PRIO_LABEL[t.priority]}</span>${t.tag ? `<span class="badge badge-gray">${esc(t.tag)}</span>` : ''}</div>
          <h4 data-edit>${esc(t.title)}</h4>
          ${t.description ? `<p class="muted">${esc(t.description)}</p>` : ''}
          <div class="task-foot">
            <span class="${overdue ? 'due-late' : 'muted'}">${t.dueDate ? (overdue ? '⚠ Overdue: ' : '📅 ') + fmtDate(t.dueDate) : ''}</span>
            <span class="task-actions">
              <button class="icon-btn" data-move="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move left" title="Move left">◀</button>
              <button class="icon-btn" data-edit aria-label="Edit" title="Edit">✎</button>
              <button class="icon-btn" data-move="1" ${idx === 2 ? 'disabled' : ''} aria-label="Move right" title="Move right">▶</button>
            </span>
          </div>
        </article>`;
    }

    function render() {
      const s = search.value.trim().toLowerCase();
      const visible = tasks.filter((t) => (!prio.value || t.priority === prio.value) &&
        (!s || `${t.title} ${t.description} ${t.tag}`.toLowerCase().includes(s)));
      ORDER.forEach((status) => {
        const col = board.querySelector(`[data-status="${status}"]`);
        const list = visible.filter((t) => t.status === status);
        col.querySelector('.count').textContent = list.length;
        col.querySelector('.column-body').innerHTML = list.length ? list.map(card).join('')
          : '<div class="col-empty">No tasks here</div>';
      });
      const done = tasks.filter((t) => t.status === 'done').length;
      document.getElementById('boardSub').textContent = `${tasks.length} tasks · ${done} done`;
    }

    async function load() {
      tasks = await api.get('/api/tasks');
      render();
    }

    async function update(taskId, changes) {
      const updated = await api.patch('/api/tasks/' + encodeURIComponent(taskId), changes);
      tasks = tasks.map((t) => (t.id === updated.id ? updated : t));
      render();
      return updated;
    }

    function openModal(task) {
      form.reset();
      form.elements.id.value = task ? task.id : '';
      document.getElementById('modalTitle').textContent = task ? 'Edit Task' : 'New Task';
      delBtn.classList.toggle('hidden', !task);
      if (task) {
        ['title', 'description', 'priority', 'status', 'dueDate', 'tag'].forEach((k) => { form.elements[k].value = task[k] || ''; });
      }
      modal.classList.add('open');
      setTimeout(() => form.elements.title.focus(), 50);
    }
    const closeModal = () => modal.classList.remove('open');

    document.getElementById('newTaskBtn').addEventListener('click', () => openModal(null));
    document.getElementById('closeModal').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

    handleForm(form, async (data) => {
      const { id: taskId, ...fields } = data;
      if (taskId) {
        await update(taskId, fields);
        toast('Task updated');
      } else {
        const t = await api.post('/api/tasks', fields);
        tasks.push(t);
        render();
        toast('Task created');
      }
      closeModal();
    });

    delBtn.addEventListener('click', async () => {
      const taskId = form.elements.id.value;
      if (!taskId || !window.confirm('Delete this task?')) return;
      try {
        await api.del('/api/tasks/' + encodeURIComponent(taskId));
        tasks = tasks.filter((t) => t.id !== taskId);
        render();
        closeModal();
        toast('Task deleted');
      } catch (e) { toast(e.message, 'error'); }
    });

    board.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-id]');
      if (!el) return;
      const task = tasks.find((t) => t.id === el.dataset.id);
      const move = e.target.closest('[data-move]');
      if (move) {
        const next = ORDER[ORDER.indexOf(task.status) + Number(move.dataset.move)];
        if (!next) return;
        try {
          await update(task.id, { status: next });
          if (next === 'done') toast('Nice! Task completed 🎉');
        } catch (err) { toast(err.message, 'error'); }
        return;
      }
      if (e.target.closest('[data-edit]')) openModal(task);
    });

    // Drag & drop between columns
    let dragId = null;
    board.addEventListener('dragstart', (e) => {
      const el = e.target.closest('[data-id]');
      if (!el) return;
      dragId = el.dataset.id;
      el.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragId); } catch (err) { /* old browsers */ }
    });
    board.addEventListener('dragend', (e) => {
      const el = e.target.closest('[data-id]');
      if (el) el.classList.remove('dragging');
      board.querySelectorAll('.column').forEach((c) => c.classList.remove('drop'));
    });
    board.addEventListener('dragover', (e) => {
      const col = e.target.closest('.column');
      if (!col || !dragId) return;
      e.preventDefault();
      board.querySelectorAll('.column').forEach((c) => c.classList.toggle('drop', c === col));
    });
    board.addEventListener('drop', async (e) => {
      const col = e.target.closest('.column');
      if (!col || !dragId) return;
      e.preventDefault();
      const task = tasks.find((t) => t.id === dragId);
      dragId = null;
      col.classList.remove('drop');
      if (!task || task.status === col.dataset.status) return;
      try {
        await update(task.id, { status: col.dataset.status });
        if (col.dataset.status === 'done') toast('Nice! Task completed 🎉');
      } catch (err) { toast(err.message, 'error'); }
    });

    let t;
    search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 150); });
    prio.addEventListener('change', render);
    load().catch((e) => toast(e.message, 'error'));
  }

  async function initProfile() {
    if (!auth.require()) return;
    const user = auth.user() || {};
    const showUser = (u) => {
      document.getElementById('profileName').textContent = u.name;
      document.getElementById('profileEmail').textContent = `${u.email} · member since ${fmtDate(u.createdAt)}`;
      document.getElementById('pname').value = u.name;
    };
    showUser(user);
    try {
      const [me, s] = await Promise.all([api.get('/api/auth/me'), api.get('/api/stats')]);
      store.set('user', me);
      showUser(me);
      document.getElementById('statsGrid').innerHTML = statCards([
        ['Total tasks', s.total], ['In progress', s.doing], ['Completed', s.done], ['Overdue', s.overdue],
      ]);
      document.getElementById('ring').style.setProperty('--p', s.completionRate);
      document.getElementById('ringText').textContent = s.completionRate + '%';
      const max = Math.max(1, ...Object.values(s.byPriority));
      document.getElementById('prioBars').innerHTML = ['high', 'medium', 'low'].map((p) => `
        <div class="bar-row"><span>${PRIO_LABEL[p]}</span><div class="bar"><span class="bar-${p}" style="width:${(s.byPriority[p] / max) * 100}%"></span></div><strong>${s.byPriority[p]}</strong></div>`).join('');
    } catch (e) { toast(e.message, 'error'); }

    handleForm(document.getElementById('profileForm'), async (d, form) => {
      const body = { name: d.name };
      if (d.newPassword) { body.newPassword = d.newPassword; body.currentPassword = d.currentPassword; }
      const u = await api.patch('/api/auth/me', body);
      store.set('user', u);
      showUser(u);
      form.elements.currentPassword.value = '';
      form.elements.newPassword.value = '';
      toast('Profile updated');
    });
    document.getElementById('logoutBtn2').addEventListener('click', () => auth.logout());
  }

  document.addEventListener('DOMContentLoaded', () => {
    const inits = { dashboard: initDashboard, profile: initProfile };
    const fn = inits[document.body.dataset.page];
    if (fn) fn();
  });
})();
