# Task Cards on the Wall

A volunteer & employee task matching system. The admin posts a task card,
and the system automatically matches it to the best-suited person based on
skills, resume, experience, availability, past performance, location,
reliability, and task level - using a simple card-game metaphor:

- **Person card levels**: Joker → 10 → Jack → Queen → King → Ace
- **Task card sizes**: Small, Medium, Large, Emergency

See the full design spec that this implements in the original task
description (card levels, matching rules, KPIs, and the level-up ladder).

## Running it

```bash
npm install
npm start        # http://localhost:3000
```

`npm run dev` restarts automatically on file changes (`node --watch`).

On first run, the app seeds four example profiles (Angela, Marcus, Sarah,
David - the "Smart Placement" example from the spec) and two demo tasks so
the Task Wall isn't empty.

## Running the tests

```bash
npm test
```

Unit tests cover the matching engine (level fit, sensitive-task gating,
availability filtering, skill/past-performance scoring) and the task
lifecycle (auto-assign, accept/decline/complete/needHelp/reassign, KPI
updates, and level-ups), using Node's built-in test runner. Tests run with
`NODE_ENV=test`, which keeps the in-memory store from writing over
`data/db.json`.

## How it's put together

- `src/constants.js` - card levels, task sizes, the size→level matching
  rules, and the task wall columns/actions from the spec.
- `src/store.js` - a tiny JSON-file-backed store (`data/db.json`). The
  dataset is small enough that a database would be overkill.
- `src/people.js` - person profiles, KPI computation (reliability score,
  on-time %, best category, etc.), and the level-up rules.
- `src/matching.js` - the matching engine: hard filters (minimum level for
  the task size, sensitive-task trust gate, current availability) followed
  by a weighted score (level fit, skill/preference match, past performance
  in that task type, reliability, location, and a workload penalty so one
  person doesn't get overloaded while someone else qualified is free).
- `src/tasks.js` - task lifecycle: create → auto-assign → accept/decline
  (declining re-runs matching, excluding whoever just declined) → complete
  (updates the assignee's KPIs and re-checks their level) / needs help.
  The "Late" column is derived (overdue + not completed) rather than a
  separate stored status.
- `src/routes/*.js` + `src/server.js` - the REST API and static file server.
- `public/` - the admin dashboard: the Task Wall (grouped by column), a
  "New Task" form covering the six intake questions from the spec, a
  people roster, and a KPI leaderboard.

## API

- `GET /api/people`, `POST /api/people`, `GET/PATCH /api/people/:id`,
  `GET /api/people/:id/kpis`
- `GET /api/tasks`, `GET /api/tasks/wall` (grouped by wall column),
  `POST /api/tasks`, `GET /api/tasks/:id`
- `POST /api/tasks/:id/action` with `{ "action": "accept" | "decline" |
  "complete" | "needHelp" | "reassign" | "note" | "proof", "payload": {...} }`
- `GET /api/kpis` - org totals + a reliability-sorted leaderboard

## Notes on the matching/leveling formulas

The spec describes the matching factors and level-up milestones
qualitatively (e.g. "Jack → Queen: shows reliability and communication
skill") but doesn't give exact thresholds. This implementation picks
concrete, documented numbers for those (see the comments in `people.js`
and `matching.js`) so the system is fully automatic; they're easy to tune
once there's real usage data to calibrate against.
