const test = require('node:test');
const assert = require('node:assert/strict');
const { resetState } = require('../src/store');
const { createPerson, getPerson } = require('../src/people');
const { createTask, getTask, getColumn, performAction } = require('../src/tasks');

test.beforeEach(() => resetState());

test('a new task auto-assigns to the best available person', () => {
  createPerson({ name: 'Angela', cardLevel: 'Queen', skills: ['phone calls'], preferredTasks: ['phone'] });
  const task = createTask({ description: 'Call the client', size: 'Medium', type: 'phone' });

  assert.equal(task.status, 'Assigned');
  assert.equal(getPerson(task.assignedTo).name, 'Angela');
  assert.equal(getPerson(task.assignedTo).currentTaskCount, 1);
});

test('accepting a task records response time and moves it to Accepted', () => {
  createPerson({ name: 'Angela', cardLevel: 'Queen' });
  const task = createTask({ description: 'Coordinate volunteers', size: 'Medium' });

  const updated = performAction(task.id, 'accept', {});
  assert.equal(updated.status, 'Accepted');
  assert.equal(typeof updated.responseMinutes, 'number');

  const person = getPerson(updated.assignedTo);
  assert.equal(person.stats.tasksAccepted, 1);
});

test('declining a task reassigns it to someone else instead of leaving it stuck', () => {
  createPerson({ name: 'First', cardLevel: 'Queen' });
  createPerson({ name: 'Second', cardLevel: 'Queen' });
  const task = createTask({ description: 'Handle paperwork', size: 'Medium' });

  const firstAssignee = task.assignedTo;
  const updated = performAction(task.id, 'decline', { reason: 'too busy' });

  assert.notEqual(updated.assignedTo, firstAssignee);
  assert.equal(updated.status, 'Assigned');
  assert.ok(updated.declinedBy.includes(firstAssignee));
});

test('a task with only one candidate who declines goes back to New for admin review', () => {
  createPerson({ name: 'OnlyOne', cardLevel: 'Queen' });
  const task = createTask({ description: 'Handle paperwork', size: 'Medium' });

  const updated = performAction(task.id, 'decline', {});
  assert.equal(updated.status, 'New');
  assert.equal(updated.assignedTo, null);
});

test('completing a task updates KPIs and can trigger a level-up', () => {
  const person = createPerson({ name: 'Newbie', cardLevel: 'Joker' });
  for (let i = 0; i < 3; i++) {
    const task = createTask({ description: 'Send a text', size: 'Small' });
    performAction(task.id, 'accept', {});
    performAction(task.id, 'complete', {});
  }
  const updated = getPerson(person.id);
  assert.equal(updated.stats.tasksCompleted, 3);
  assert.equal(updated.cardLevel, '10');
});

test('completing a task after its due date counts as late, not on-time', () => {
  createPerson({ name: 'Slow', cardLevel: 'Queen' });
  const task = createTask({
    description: 'Send report',
    size: 'Medium',
    dueDate: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  });
  performAction(task.id, 'accept', {});
  const completed = performAction(task.id, 'complete', {});
  const person = getPerson(completed.assignedTo);

  assert.equal(person.stats.lateCount, 1);
  assert.equal(person.stats.onTimeCount, 0);
});

test('an overdue, not-yet-completed task shows up in the Late column', () => {
  createPerson({ name: 'Someone', cardLevel: 'Queen' });
  const task = createTask({
    description: 'Overdue thing',
    size: 'Medium',
    dueDate: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  });
  assert.equal(getColumn(task), 'Late');
});

test('needHelp and note/proof actions update status and are recorded in history', () => {
  createPerson({ name: 'Helper', cardLevel: 'Queen' });
  const task = createTask({ description: 'Big project', size: 'Medium' });
  performAction(task.id, 'accept', {});

  const noted = performAction(task.id, 'note', { note: 'started on this' });
  assert.equal(noted.status, 'InProgress');
  assert.equal(noted.notes.length, 1);

  const help = performAction(task.id, 'needHelp', { note: 'stuck on part 2' });
  assert.equal(help.status, 'NeedsHelp');

  const completed = performAction(task.id, 'complete', { proof: 'done, see attached' });
  assert.equal(completed.status, 'Completed');
  assert.equal(completed.proof, 'done, see attached');
});

test('admin can manually reassign a task to a specific person', () => {
  createPerson({ name: 'Original', cardLevel: 'Queen' });
  const other = createPerson({ name: 'Other', cardLevel: 'Queen' });
  const task = createTask({ description: 'Manage the event', size: 'Large' });

  const reassigned = performAction(task.id, 'reassign', { personId: other.id });
  assert.equal(reassigned.assignedTo, other.id);
  assert.equal(reassigned.status, 'Assigned');
});

test('unknown action is rejected', () => {
  createPerson({ name: 'Someone', cardLevel: 'Queen' });
  const task = createTask({ description: 'A task', size: 'Small' });
  assert.throws(() => performAction(task.id, 'not-a-real-action', {}));
});
