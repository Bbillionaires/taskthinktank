const WALL_COLUMNS = ['New', 'Assigned', 'Accepted', 'In Progress', 'Completed', 'Late', 'Needs Help'];

let peopleCache = [];

const $ = (sel) => document.querySelector(sel);

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add('hidden'), 3000);
}

async function api(path, options) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Request failed');
  return body;
}

function levelBadge(level) {
  if (!level) return '';
  return `<span class="badge level-badge level-${level.replace(/\s/g, '')}">${level}</span>`;
}

function fmtDate(iso) {
  if (!iso) return 'No due date';
  const d = new Date(iso);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function actionsFor(task) {
  const buttons = [];
  if (task.status === 'Assigned') {
    buttons.push(['Accept', 'accept'], ['Decline', 'decline']);
  }
  if (['Accepted', 'InProgress', 'NeedsHelp'].includes(task.status)) {
    buttons.push(['Mark Complete', 'complete'], ['Add Note', 'note'], ['Upload Proof', 'proof']);
    if (task.status !== 'NeedsHelp') buttons.push(['Need Help', 'needHelp']);
  }
  return buttons;
}

function taskCard(task) {
  const buttons = actionsFor(task);
  const reassignOptions = peopleCache
    .map((p) => `<option value="${p.id}" ${p.id === task.assignedTo ? 'selected' : ''}>${p.name} (${p.cardLevel})</option>`)
    .join('');

  return `
    <div class="card col-${task.column.replace(/\s/g, '')}" data-id="${task.id}">
      <div class="card-title">${escapeHtml(task.title)}</div>
      <div class="badge-row">
        <span class="badge">${task.size}</span>
        <span class="badge priority-${task.priority}">${task.priority}</span>
        ${levelBadge(task.assigneeLevel)}
      </div>
      <div class="meta-line">Due: ${fmtDate(task.dueDate)}</div>
      <div class="meta-line">Assigned to: ${task.assigneeName || 'Unassigned - needs admin review'}</div>
      ${task.matchReason ? `<div class="reason">${escapeHtml(task.matchReason)}</div>` : ''}
      <div class="card-actions">
        ${buttons.map(([label, action]) => `<button data-action="${action}" data-id="${task.id}">${label}</button>`).join('')}
        <select data-reassign="${task.id}">
          <option value="">Reassign to...</option>
          ${reassignOptions}
        </select>
      </div>
    </div>
  `;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

async function loadWall() {
  const wall = await api('/tasks/wall');
  const container = $('#wall');
  container.innerHTML = WALL_COLUMNS.map((col) => {
    const tasks = wall[col] || [];
    return `
      <div class="column">
        <h3>${col} <span>${tasks.length}</span></h3>
        ${tasks.map(taskCard).join('') || '<div class="meta-line">No tasks</div>'}
      </div>
    `;
  }).join('');
}

async function loadPeople() {
  peopleCache = await api('/people');
  $('#peopleList').innerHTML = peopleCache.map((p) => `
    <div class="person-card">
      <h4>${escapeHtml(p.name)} ${levelBadge(p.cardLevel)}</h4>
      <div class="meta-line">Skills: ${p.skills.join(', ') || 'none listed'}</div>
      <div class="meta-line">Availability: ${p.availability.timeOfDay}${p.availability.currentlyAvailable ? '' : ' (currently unavailable)'}</div>
      <div class="meta-line">Location: ${p.location || 'n/a'}</div>
      <div class="meta-line">Best at: ${p.kpis.bestTaskCategory || 'not enough data yet'}</div>
      <div class="meta-line">Reliability: ${p.kpis.reliabilityScore}/100</div>
      <div class="meta-line">Active tasks: ${p.currentTaskCount}</div>
    </div>
  `).join('');
}

async function loadKpis() {
  const data = await api('/kpis');
  $('#orgTotals').innerHTML = Object.entries(data.orgTotals).map(([key, value]) => `
    <div class="stat"><div class="num">${value}</div><div class="label">${key}</div></div>
  `).join('');
  $('#kpiRows').innerHTML = data.leaderboard.map((p) => `
    <tr>
      <td>${escapeHtml(p.name)}</td>
      <td>${levelBadge(p.cardLevel)}</td>
      <td>${p.tasksCompleted}</td>
      <td>${p.tasksMissed}</td>
      <td>${p.onTimePercentage ?? '-'}</td>
      <td>${p.averageResponseMinutes ?? '-'}</td>
      <td>${p.reliabilityScore}</td>
      <td>${p.bestTaskCategory || '-'}</td>
      <td>${p.acceptRate ?? '-'}</td>
    </tr>
  `).join('');
}

async function refreshAll() {
  await Promise.all([loadWall(), loadPeople(), loadKpis()]);
}

function switchView(view) {
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
  document.querySelectorAll('.view').forEach((section) => section.classList.remove('active'));
  $(`#${view}View`).classList.add('active');
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

$('#newTaskBtn').addEventListener('click', () => $('#taskModal').classList.remove('hidden'));
$('#cancelTaskBtn').addEventListener('click', () => $('#taskModal').classList.add('hidden'));

$('#taskForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const payload = {
    description: form.get('description'),
    size: form.get('size') || undefined,
    type: form.get('type') || undefined,
    dueDate: form.get('dueDate') ? new Date(form.get('dueDate')).toISOString() : undefined,
    skillsNeeded: form.get('skillsNeeded')
      ? form.get('skillsNeeded').split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    location: form.get('location') || undefined,
    sensitive: form.get('sensitive') === 'on',
  };
  try {
    const task = await api('/tasks', { method: 'POST', body: JSON.stringify(payload) });
    showToast(task.assigneeName ? `Task assigned successfully to ${task.assigneeName}.` : 'Task posted - needs admin review (no match found).');
    e.target.reset();
    $('#taskModal').classList.add('hidden');
    await refreshAll();
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
});

$('#wall').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { id, action } = btn.dataset;
  let payload = {};
  if (action === 'note') {
    const note = prompt('Add a note:');
    if (note === null) return;
    payload = { note };
  }
  if (action === 'proof') {
    const proof = prompt('Proof of completion (link or description):');
    if (proof === null) return;
    payload = { proof };
  }
  if (action === 'needHelp') {
    const note = prompt('What do they need help with?') || '';
    payload = { note };
  }
  if (action === 'decline') {
    const reason = prompt('Reason for declining (optional):') || '';
    payload = { reason };
  }
  try {
    await api(`/tasks/${id}/action`, { method: 'POST', body: JSON.stringify({ action, payload }) });
    showToast(`Task updated: ${action}`);
    await refreshAll();
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
});

$('#wall').addEventListener('change', async (e) => {
  const select = e.target.closest('select[data-reassign]');
  if (!select || !select.value) return;
  const id = select.dataset.reassign;
  try {
    await api(`/tasks/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'reassign', payload: { personId: select.value } }),
    });
    showToast('Task reassigned.');
    await refreshAll();
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
});

refreshAll();
setInterval(refreshAll, 30000);
