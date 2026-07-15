const crypto = require('node:crypto');
const { getState, save } = require('./store');
const { CARD_LEVELS, LEVEL_RANK } = require('./constants');

function freshStats() {
  return {
    tasksCompleted: 0,
    tasksMissed: 0,
    tasksAccepted: 0,
    tasksDeclined: 0,
    onTimeCount: 0,
    lateCount: 0,
    totalResponseMinutes: 0,
    responseSamples: 0,
    leadershipTasksCompleted: 0, // Large/management tasks completed successfully
    emergencyTasksCompleted: 0,
    categoryCounts: {}, // taskType -> completed count, used for "best at X"
    feedbackTotal: 0,
    feedbackCount: 0,
  };
}

function createPerson(input) {
  const state = getState();
  const person = {
    id: crypto.randomUUID(),
    name: input.name,
    contact: input.contact || {},
    skills: input.skills || [],
    resumeNotes: input.resumeNotes || '',
    experienceYears: input.experienceYears || 0,
    location: input.location || '',
    availability: {
      days: input.availability?.days || [],
      timeOfDay: input.availability?.timeOfDay || 'anytime',
      currentlyAvailable: input.availability?.currentlyAvailable !== false,
    },
    preferredTasks: input.preferredTasks || [],
    cardLevel: input.cardLevel || 'Joker',
    stats: freshStats(),
    currentTaskCount: 0,
    createdAt: new Date().toISOString(),
  };
  state.people.push(person);
  save();
  return person;
}

function listPeople() {
  return getState().people;
}

function getPerson(id) {
  return getState().people.find((p) => p.id === id) || null;
}

function updatePerson(id, patch) {
  const person = getPerson(id);
  if (!person) return null;
  Object.assign(person, patch);
  save();
  return person;
}

// Reliability is a 0-100 score blending on-time delivery, follow-through
// (completed vs missed/declined), and responsiveness. It drives both
// matching (prefer reliable people) and leveling up.
function computeReliabilityScore(stats) {
  const onTimeTotal = stats.onTimeCount + stats.lateCount;
  const onTimeRate = onTimeTotal > 0 ? stats.onTimeCount / onTimeTotal : 1;

  const followThroughTotal = stats.tasksCompleted + stats.tasksMissed;
  const followThroughRate = followThroughTotal > 0 ? stats.tasksCompleted / followThroughTotal : 1;

  const avgResponseMinutes = stats.responseSamples > 0
    ? stats.totalResponseMinutes / stats.responseSamples
    : 60; // assume a reasonable default until we have data
  // Responding within 30 minutes is "fast"; beyond 4 hours scores 0.
  const responsiveness = Math.max(0, Math.min(1, 1 - (avgResponseMinutes - 30) / (240 - 30)));

  const score = onTimeRate * 60 + followThroughRate * 25 + responsiveness * 15;
  return Math.round(Math.max(0, Math.min(100, score)));
}

function bestCategory(stats) {
  const entries = Object.entries(stats.categoryCounts);
  if (entries.length === 0) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

// Level-up rules, applied after every completed task, roughly following the
// "How People Level Up" progression in the spec. Each rule only allows
// moving up one level at a time so progress stays traceable.
function recalcLevel(person) {
  const s = person.stats;
  const reliability = computeReliabilityScore(s);
  person.stats.reliabilityScore = reliability;

  const currentRank = LEVEL_RANK[person.cardLevel];

  const promotions = [
    // Joker -> 10: completes 3 simple tasks
    () => person.cardLevel === 'Joker' && s.tasksCompleted >= 3 ? '10' : null,
    // 10 -> Jack: completes 10 tasks on time
    () => person.cardLevel === '10' && s.onTimeCount >= 10 ? 'Jack' : null,
    // Jack -> Queen: reliable and shows communication skill
    () => person.cardLevel === 'Jack' && reliability >= 80 && s.tasksCompleted >= 15 ? 'Queen' : null,
    // Queen -> King: can manage others / handle bigger (Large) tasks
    () => person.cardLevel === 'Queen' && reliability >= 85 && s.leadershipTasksCompleted >= 3 ? 'King' : null,
    // King -> Ace: top performer, proven under pressure (Emergency tasks)
    () => person.cardLevel === 'King' && reliability >= 90 && s.emergencyTasksCompleted >= 3 && s.tasksMissed === 0 ? 'Ace' : null,
  ];

  for (const rule of promotions) {
    const next = rule();
    if (next && LEVEL_RANK[next] > currentRank) {
      person.cardLevel = next;
      break; // one promotion per recalculation keeps history easy to follow
    }
  }
}

function kpis(person) {
  const s = person.stats;
  const totalAssignments = s.tasksAccepted + s.tasksDeclined;
  return {
    tasksCompleted: s.tasksCompleted,
    tasksMissed: s.tasksMissed,
    tasksAccepted: s.tasksAccepted,
    tasksDeclined: s.tasksDeclined,
    onTimePercentage: (s.onTimeCount + s.lateCount) > 0
      ? Math.round((s.onTimeCount / (s.onTimeCount + s.lateCount)) * 100)
      : null,
    averageResponseMinutes: s.responseSamples > 0
      ? Math.round(s.totalResponseMinutes / s.responseSamples)
      : null,
    reliabilityScore: s.reliabilityScore ?? computeReliabilityScore(s),
    bestTaskCategory: bestCategory(s),
    leadershipTasksCompleted: s.leadershipTasksCompleted,
    acceptRate: totalAssignments > 0 ? Math.round((s.tasksAccepted / totalAssignments) * 100) : null,
    averageFeedback: s.feedbackCount > 0 ? Math.round((s.feedbackTotal / s.feedbackCount) * 10) / 10 : null,
    cardLevel: person.cardLevel,
  };
}

module.exports = {
  CARD_LEVELS,
  createPerson,
  listPeople,
  getPerson,
  updatePerson,
  computeReliabilityScore,
  recalcLevel,
  kpis,
  freshStats,
};
