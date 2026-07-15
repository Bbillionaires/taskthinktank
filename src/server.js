const path = require('node:path');
const express = require('express');

const peopleRoutes = require('./routes/people');
const taskRoutes = require('./routes/tasks');
const kpiRoutes = require('./routes/kpis');
const { seedIfEmpty } = require('./seed');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/people', peopleRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/kpis', kpiRoutes);

app.get('/api/health', (req, res) => res.json({ ok: true }));

seedIfEmpty();

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Task Cards on the Wall running at http://localhost:${PORT}`);
  });
}

module.exports = app;
