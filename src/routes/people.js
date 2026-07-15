const express = require('express');
const people = require('../people');

const router = express.Router();

router.get('/', (req, res) => {
  const list = people.listPeople().map((p) => ({ ...p, kpis: people.kpis(p) }));
  res.json(list);
});

router.post('/', (req, res) => {
  if (!req.body || !req.body.name) {
    return res.status(400).json({ error: 'name is required' });
  }
  const person = people.createPerson(req.body);
  res.status(201).json(person);
});

router.get('/:id', (req, res) => {
  const person = people.getPerson(req.params.id);
  if (!person) return res.status(404).json({ error: 'Person not found' });
  res.json({ ...person, kpis: people.kpis(person) });
});

router.patch('/:id', (req, res) => {
  const person = people.updatePerson(req.params.id, req.body || {});
  if (!person) return res.status(404).json({ error: 'Person not found' });
  res.json(person);
});

router.get('/:id/kpis', (req, res) => {
  const person = people.getPerson(req.params.id);
  if (!person) return res.status(404).json({ error: 'Person not found' });
  res.json(people.kpis(person));
});

module.exports = router;
