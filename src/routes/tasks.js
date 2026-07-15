const express = require('express');
const tasks = require('../tasks');
const people = require('../people');
const { TASK_WALL_COLUMNS, TASK_ACTIONS } = require('../constants');

const router = express.Router();

function enrich(task) {
  const assignee = task.assignedTo ? people.getPerson(task.assignedTo) : null;
  const backup = task.backupPersonId ? people.getPerson(task.backupPersonId) : null;
  return {
    ...task,
    column: tasks.getColumn(task),
    assigneeName: assignee ? assignee.name : null,
    assigneeLevel: assignee ? assignee.cardLevel : null,
    backupName: backup ? backup.name : null,
  };
}

router.get('/', (req, res) => {
  res.json(tasks.listTasks().map(enrich));
});

router.get('/wall', (req, res) => {
  const all = tasks.listTasks().map(enrich);
  const wall = {};
  for (const column of TASK_WALL_COLUMNS) wall[column] = [];
  for (const task of all) wall[task.column].push(task);
  res.json(wall);
});

router.post('/', (req, res) => {
  if (!req.body || (!req.body.title && !req.body.description)) {
    return res.status(400).json({ error: 'title or description is required' });
  }
  const task = tasks.createTask(req.body);
  res.status(201).json(enrich(task));
});

router.get('/:id', (req, res) => {
  const task = tasks.getTask(req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(enrich(task));
});

router.post('/:id/action', (req, res) => {
  const { action, payload } = req.body || {};
  if (!TASK_ACTIONS.includes(action)) {
    return res.status(400).json({ error: `action must be one of: ${TASK_ACTIONS.join(', ')}` });
  }
  try {
    const task = tasks.performAction(req.params.id, action, payload || {});
    res.json(enrich(task));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
