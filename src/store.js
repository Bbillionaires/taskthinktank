// Tiny JSON-file backed data store. The dataset for this kind of tool
// (a roster of people and their task cards) is small, so a single file
// with synchronous reads/writes is simpler and more debuggable than a
// database, while still surviving restarts.
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

function emptyState() {
  return { people: [], tasks: [] };
}

function load() {
  if (!fs.existsSync(DATA_FILE)) {
    return emptyState();
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  if (!raw.trim()) return emptyState();
  return JSON.parse(raw);
}

const isTest = process.env.NODE_ENV === 'test';

let state = isTest ? emptyState() : load();

function persist() {
  if (isTest) return; // keep test runs from writing over real data/db.json
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

function getState() {
  return state;
}

function replaceState(next) {
  state = next;
  persist();
}

function save() {
  persist();
}

// Test-only helper: reset in-memory state without touching disk, so each
// test can start from a clean slate within the same process.
function resetState() {
  state = emptyState();
}

module.exports = { getState, replaceState, save, resetState };
