const crypto = require('node:crypto');
const { getState, save } = require('./store');
const { getPerson, recalcLevel } = require('./people');
const { inferTaskType, inferTaskSize, derivePriority, matchTask } = require('./matching');

const STATUS_TO_COLUMN = {
  New: 'New',
  Assigned: 'Assigned',
  Accepted: 'Accepted',
  InProgress: 'In Progress',
  Completed: 'Completed',
  NeedsHelp: 'Needs Help',
};

function addHistory(task, action, note) {
  task.history.push({ ts: new Date().toISOString(), action, note: note || null });
}

function changeCurrentTaskCount(personId, delta) {
  const person = getPerson(personId);
  if (!person) return;
  person.currentTaskCount = Math.max(0, (person.currentTaskCount || 0) + delta);
}

// The 6 questions from the spec, with sensible fallbacks so the flow keeps
// working even if the admin only typed a free-text description.
function createTask(input) {
  const state = getState();
  const description = input.description || input.title || '';
  const size = input.size || inferTaskSize(description);
  const type = input.type || inferTaskType(description);

  const task = {
    id: crypto.randomUUID(),
    title: input.title || description.slice(0, 80),
    description,
    size,
    type,
    skillsNeeded: input.skillsNeeded || [],
    sensitive: !!input.sensitive,
    location: input.location || '',
    dueDate: input.dueDate || null,
    priority: derivePriority(size, input.dueDate),
    status: 'New',
    assignedTo: null,
    backupPersonId: null,
    matchReason: null,
    notes: [],
    proof: null,
    history: [],
    declinedBy: [],
    createdAt: new Date().toISOString(),
    assignedAt: null,
    acceptedAt: null,
    completedAt: null,
    responseMinutes: null,
  };

  addHistory(task, 'created');
  state.tasks.push(task);
  autoAssign(task);
  save();
  return task;
}

function autoAssign(task) {
  const { people } = getState();
  const excluded = new Set(task.declinedBy || []);
  const candidates = people.filter((p) => !excluded.has(p.id));
  const result = matchTask(task, candidates);
  if (!result.best) {
    task.matchReason = result.reason;
    addHistory(task, 'needs_review', result.reason);
    return;
  }
  task.assignedTo = result.best.id;
  task.backupPersonId = result.backup ? result.backup.id : null;
  task.matchReason = result.reason;
  task.status = 'Assigned';
  task.assignedAt = new Date().toISOString();
  changeCurrentTaskCount(result.best.id, +1);
  addHistory(task, 'assigned', `${result.reason} (backup: ${result.backup ? result.backup.name : 'none'})`);
}

function listTasks() {
  return getState().tasks;
}

function getTask(id) {
  return getState().tasks.find((t) => t.id === id) || null;
}

function getColumn(task) {
  if (task.status === 'Completed' || task.status === 'NeedsHelp') return STATUS_TO_COLUMN[task.status];
  if (task.dueDate && new Date(task.dueDate).getTime() < Date.now()) return 'Late';
  return STATUS_TO_COLUMN[task.status];
}

function minutesBetween(a, b) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

function acceptTask(task) {
  if (task.status !== 'Assigned') throw new Error(`Cannot accept a task in status ${task.status}`);
  const person = getPerson(task.assignedTo);
  task.status = 'Accepted';
  task.acceptedAt = new Date().toISOString();
  task.responseMinutes = minutesBetween(task.assignedAt, task.acceptedAt);
  if (person) {
    person.stats.tasksAccepted += 1;
    person.stats.totalResponseMinutes += task.responseMinutes;
    person.stats.responseSamples += 1;
  }
  addHistory(task, 'accepted');
}

function declineTask(task, reason) {
  if (task.status !== 'Assigned') throw new Error(`Cannot decline a task in status ${task.status}`);
  const decliner = getPerson(task.assignedTo);
  if (decliner) {
    decliner.stats.tasksDeclined += 1;
    changeCurrentTaskCount(decliner.id, -1);
    task.declinedBy.push(decliner.id);
  }
  addHistory(task, 'declined', reason);

  // Re-run matching, excluding everyone who has already declined this task.
  task.assignedTo = null;
  task.status = 'New';
  task.assignedAt = null;
  autoAssign(task);
}

function completeTask(task, proofNote) {
  if (!['Accepted', 'InProgress', 'NeedsHelp'].includes(task.status)) {
    throw new Error(`Cannot complete a task in status ${task.status}`);
  }
  const person = getPerson(task.assignedTo);
  task.status = 'Completed';
  task.completedAt = new Date().toISOString();
  if (proofNote) task.proof = proofNote;

  if (person) {
    const onTime = !task.dueDate || new Date(task.completedAt) <= new Date(task.dueDate);
    person.stats.tasksCompleted += 1;
    if (onTime) person.stats.onTimeCount += 1;
    else person.stats.lateCount += 1;
    person.stats.categoryCounts[task.type] = (person.stats.categoryCounts[task.type] || 0) + 1;
    if (task.size === 'Large' || task.type === 'management') person.stats.leadershipTasksCompleted += 1;
    if (task.size === 'Emergency') person.stats.emergencyTasksCompleted += 1;
    recalcLevel(person);
    changeCurrentTaskCount(person.id, -1);
  }
  addHistory(task, 'completed', proofNote);
}

function needHelp(task, note) {
  if (!['Accepted', 'InProgress'].includes(task.status)) {
    throw new Error(`Cannot flag needs-help on a task in status ${task.status}`);
  }
  task.status = 'NeedsHelp';
  addHistory(task, 'needs_help', note);
}

function reassignTask(task, personId, reason) {
  const previous = task.assignedTo;
  if (previous) changeCurrentTaskCount(previous, -1);

  if (personId) {
    const person = getPerson(personId);
    if (!person) throw new Error('Unknown person');
    task.assignedTo = person.id;
    task.status = 'Assigned';
    task.assignedAt = new Date().toISOString();
    task.acceptedAt = null;
    task.matchReason = reason || `Manually reassigned to ${person.name} by admin.`;
    changeCurrentTaskCount(person.id, +1);
    addHistory(task, 'reassigned', task.matchReason);
  } else {
    task.assignedTo = null;
    task.status = 'New';
    task.assignedAt = null;
    autoAssign(task);
    addHistory(task, 'reassigned', 'Sent back for automatic re-matching.');
  }
}

function addNote(task, note) {
  task.notes.push({ ts: new Date().toISOString(), note });
  if (task.status === 'Accepted') task.status = 'InProgress';
  addHistory(task, 'note', note);
}

function addProof(task, proofUrlOrNote) {
  task.proof = proofUrlOrNote;
  if (task.status === 'Accepted') task.status = 'InProgress';
  addHistory(task, 'proof', proofUrlOrNote);
}

const ACTION_HANDLERS = {
  accept: (task) => acceptTask(task),
  decline: (task, payload) => declineTask(task, payload?.reason),
  complete: (task, payload) => completeTask(task, payload?.proof),
  needHelp: (task, payload) => needHelp(task, payload?.note),
  reassign: (task, payload) => reassignTask(task, payload?.personId, payload?.reason),
  note: (task, payload) => addNote(task, payload?.note || ''),
  proof: (task, payload) => addProof(task, payload?.proof || ''),
};

function performAction(taskId, action, payload) {
  const task = getTask(taskId);
  if (!task) throw new Error('Task not found');
  const handler = ACTION_HANDLERS[action];
  if (!handler) throw new Error(`Unknown action: ${action}`);
  handler(task, payload);
  save();
  return task;
}

module.exports = {
  createTask,
  listTasks,
  getTask,
  getColumn,
  performAction,
};
