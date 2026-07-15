const express = require('express');
const people = require('../people');
const tasks = require('../tasks');

const router = express.Router();

router.get('/', (req, res) => {
  const roster = people.listPeople().map((p) => ({
    id: p.id,
    name: p.name,
    cardLevel: p.cardLevel,
    ...people.kpis(p),
  }));

  const allTasks = tasks.listTasks();
  const orgTotals = {
    totalTasks: allTasks.length,
    completed: allTasks.filter((t) => t.status === 'Completed').length,
    needsHelp: allTasks.filter((t) => t.status === 'NeedsHelp').length,
    late: allTasks.filter((t) => tasks.getColumn(t) === 'Late').length,
    unmatched: allTasks.filter((t) => t.status === 'New').length,
  };

  res.json({
    orgTotals,
    leaderboard: roster.sort((a, b) => (b.reliabilityScore || 0) - (a.reliabilityScore || 0)),
  });
});

module.exports = router;
