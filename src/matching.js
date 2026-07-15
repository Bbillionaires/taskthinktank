const { LEVEL_RANK, TASK_SIZE_RULES, SENSITIVE_MIN_LEVEL } = require('./constants');

// --- Task intake helpers -----------------------------------------------
// "When the admin adds a task, the system asks simple questions" - if the
// admin didn't answer one, make a best-effort guess from the free-text
// description so the flow still works end to end.

const TYPE_KEYWORDS = {
  text: ['text', 'sms', 'message all', 'group text'],
  phone: ['call', 'phone'],
  email: ['email'],
  field: ['pick up', 'deliver', 'drop off', 'on-site', 'in person', 'visit'],
  paperwork: ['paperwork', 'form', 'document', 'file', 'report'],
  management: ['manage', 'lead', 'train', 'oversee', 'coordinate the team'],
};

const SIZE_KEYWORDS = {
  Emergency: ['emergency', 'urgent', 'asap', 'missed shift', 'last-minute', 'last minute'],
  Large: ['project', 'lead a group', 'represent the organization', 'sensitive information', 'train another'],
  Medium: ['client', 'coordinate', 'paperwork', 'schedule', 'important email'],
  Small: ['call', 'text', 'confirm', 'pick up', 'follow-up', 'follow up'],
};

function inferTaskType(description = '') {
  const text = description.toLowerCase();
  for (const [type, keywords] of Object.entries(TYPE_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k))) return type;
  }
  return 'email';
}

function inferTaskSize(description = '') {
  const text = description.toLowerCase();
  for (const size of ['Emergency', 'Large', 'Medium', 'Small']) {
    if (SIZE_KEYWORDS[size].some((k) => text.includes(k))) return size;
  }
  return 'Small';
}

function derivePriority(size, dueDate) {
  const basePriority = { Small: 'Low', Medium: 'Normal', Large: 'High', Emergency: 'Urgent' }[size];
  if (!dueDate) return basePriority;
  const hoursUntilDue = (new Date(dueDate).getTime() - Date.now()) / (1000 * 60 * 60);
  if (hoursUntilDue <= 24 && basePriority !== 'Urgent') {
    const order = ['Low', 'Normal', 'High', 'Urgent'];
    return order[Math.min(order.indexOf(basePriority) + 1, order.length - 1)];
  }
  return basePriority;
}

// --- Matching ------------------------------------------------------------

function passesHardFilters(person, task) {
  const rules = TASK_SIZE_RULES[task.size];
  if (LEVEL_RANK[person.cardLevel] < LEVEL_RANK[rules.minLevel]) return false;
  if (task.sensitive && LEVEL_RANK[person.cardLevel] < LEVEL_RANK[SENSITIVE_MIN_LEVEL]) return false;
  if (!person.availability.currentlyAvailable) return false;
  return true;
}

function levelFitScore(person, task) {
  const rules = TASK_SIZE_RULES[task.size];
  const idealIndex = rules.idealLevels.indexOf(person.cardLevel);
  if (idealIndex === -1) return 12; // qualified but overqualified/underused fit
  return 30 - idealIndex * 4; // most-typical level for this size scores highest
}

function skillScore(person, task) {
  const needed = task.skillsNeeded || [];
  let base;
  if (needed.length === 0) {
    base = 10;
  } else {
    const matched = needed.filter((skill) =>
      person.skills.some((s) => s.toLowerCase() === skill.toLowerCase())
    ).length;
    base = Math.round(20 * (matched / needed.length));
  }
  const preferredBonus = person.preferredTasks.includes(task.type) ? 5 : 0;
  return base + preferredBonus;
}

function pastPerformanceScore(person, task) {
  const count = person.stats.categoryCounts[task.type] || 0;
  return Math.min(15, count * 3);
}

function reliabilityScore(person) {
  const score = person.stats.reliabilityScore ?? 50;
  return Math.round((score / 100) * 20);
}

function locationScore(person, task) {
  if (!task.location) return 0;
  if (!person.location) return 0;
  if (person.location.toLowerCase() === task.location.toLowerCase()) return 5;
  return task.type === 'field' ? -5 : 0;
}

function workloadPenalty(person) {
  return Math.min(20, person.currentTaskCount * 4);
}

function scoreCandidate(person, task) {
  const breakdown = {
    levelFit: levelFitScore(person, task),
    skills: skillScore(person, task),
    pastPerformance: pastPerformanceScore(person, task),
    reliability: reliabilityScore(person),
    location: locationScore(person, task),
    workloadPenalty: workloadPenalty(person),
  };
  const total = breakdown.levelFit + breakdown.skills + breakdown.pastPerformance
    + breakdown.reliability + breakdown.location - breakdown.workloadPenalty;
  return { person, breakdown, total };
}

function buildReason(candidate, task) {
  const { person, breakdown } = candidate;
  const reasons = [];
  if (breakdown.skills >= 15) reasons.push(`have strong ${task.type} / skill experience`);
  else if (breakdown.skills > 0) reasons.push('have relevant skills for this task');
  if (person.availability.currentlyAvailable) reasons.push(`are available (${person.availability.timeOfDay})`);
  if (breakdown.pastPerformance > 0) reasons.push(`have done well on similar (${task.type}) tasks before`);
  if (breakdown.reliability >= 15) reasons.push('have a high completion / reliability score');
  if (breakdown.levelFit >= 26) {
    const article = /^[aeiou]/i.test(task.size) ? 'an' : 'a';
    reasons.push(`are a great fit for ${article} ${task.size.toLowerCase()} task at the ${person.cardLevel} level`);
  }
  if (reasons.length === 0) reasons.push(`are the best qualified ${person.cardLevel} available`);
  return `Assigned to ${person.name} because they ${reasons.join(', ')}.`;
}

// Returns { best, backup, reason, ranked } or { best: null, reason } when no
// one qualifies and the spec says to send it back to the admin instead.
function matchTask(task, people) {
  const eligible = people.filter((p) => passesHardFilters(p, task));
  if (eligible.length === 0) {
    return {
      best: null,
      backup: null,
      reason: 'No one currently qualifies or is available for this task. Please review it manually.',
      ranked: [],
    };
  }

  const ranked = eligible
    .map((p) => scoreCandidate(p, task))
    .sort((a, b) => b.total - a.total);

  const best = ranked[0];
  const backup = ranked[1] || null;

  return {
    best: best.person,
    backup: backup ? backup.person : null,
    reason: buildReason(best, task),
    ranked,
  };
}

module.exports = {
  inferTaskType,
  inferTaskSize,
  derivePriority,
  matchTask,
  passesHardFilters,
  scoreCandidate,
};
