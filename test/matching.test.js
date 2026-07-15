const test = require('node:test');
const assert = require('node:assert/strict');
const { resetState } = require('../src/store');
const { createPerson } = require('../src/people');
const { matchTask, inferTaskSize, inferTaskType, derivePriority } = require('../src/matching');

test.beforeEach(() => resetState());

test('small tasks prefer low-level people over an Ace, even if the Ace is available', () => {
  createPerson({ name: 'Rookie', cardLevel: 'Joker', skills: ['texting'], preferredTasks: ['text'] });
  createPerson({ name: 'TopDog', cardLevel: 'Ace', skills: ['texting'], preferredTasks: ['text'] });

  const task = { size: 'Small', type: 'text', skillsNeeded: [], sensitive: false, location: '' };
  const { getState } = require('../src/store');
  const result = matchTask(task, getState().people);

  assert.equal(result.best.name, 'Rookie');
});

test('a Joker cannot be matched to an Emergency task', () => {
  createPerson({ name: 'Rookie', cardLevel: 'Joker' });
  const { getState } = require('../src/store');
  const task = { size: 'Emergency', type: 'phone', skillsNeeded: [], sensitive: false, location: '' };
  const result = matchTask(task, getState().people);

  assert.equal(result.best, null);
  assert.match(result.reason, /review/i);
});

test('sensitive tasks require at least Queen even for a Small task', () => {
  createPerson({ name: 'Jack1', cardLevel: 'Jack' });
  createPerson({ name: 'Queen1', cardLevel: 'Queen' });
  const { getState } = require('../src/store');
  const task = { size: 'Small', type: 'paperwork', skillsNeeded: [], sensitive: true, location: '' };
  const result = matchTask(task, getState().people);

  assert.equal(result.best.name, 'Queen1');
});

test('unavailable people are excluded from matching', () => {
  createPerson({ name: 'Busy', cardLevel: 'Queen', availability: { currentlyAvailable: false } });
  const { getState } = require('../src/store');
  const task = { size: 'Medium', type: 'email', skillsNeeded: [], sensitive: false, location: '' };
  const result = matchTask(task, getState().people);

  assert.equal(result.best, null);
});

test('skills and past performance push the better-fit candidate ahead within the same level', () => {
  createPerson({ name: 'Generalist', cardLevel: 'Queen', skills: [] });
  const specialist = createPerson({ name: 'Specialist', cardLevel: 'Queen', skills: ['paperwork'] });
  specialist.stats.categoryCounts.paperwork = 5;

  const { getState } = require('../src/store');
  const task = { size: 'Medium', type: 'paperwork', skillsNeeded: ['paperwork'], sensitive: false, location: '' };
  const result = matchTask(task, getState().people);

  assert.equal(result.best.name, 'Specialist');
});

test('inferTaskSize/Type fall back to keywords from free text', () => {
  assert.equal(inferTaskSize('This is an emergency, missed shift tonight'), 'Emergency');
  assert.equal(inferTaskSize('Please confirm attendance for the picnic'), 'Small');
  assert.equal(inferTaskType('Send reminder texts to everyone'), 'text');
  assert.equal(inferTaskType('Please call the client back'), 'phone');
});

test('derivePriority bumps priority when the due date is within 24 hours', () => {
  const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  assert.equal(derivePriority('Small', soon), 'Normal');
  assert.equal(derivePriority('Medium', soon), 'High');
});
