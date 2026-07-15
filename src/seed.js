const { getState } = require('./store');
const { createPerson } = require('./people');
const { createTask } = require('./tasks');

// Seeds the four example profiles from the spec's "Smart Placement" section
// plus one demo task, so a fresh install shows a working example instead of
// an empty wall. Only runs when the data store is completely empty.
function seedIfEmpty() {
  const state = getState();
  if (state.people.length > 0 || state.tasks.length > 0) return;

  const angela = createPerson({
    name: 'Angela',
    contact: { email: 'angela@example.org', phone: '555-0101' },
    skills: ['phone calls', 'scheduling', 'community outreach', 'communication'],
    resumeNotes: '3 years volunteer coordinator experience.',
    experienceYears: 3,
    location: 'Springfield',
    availability: { timeOfDay: 'evening', currentlyAvailable: true },
    preferredTasks: ['phone'],
    cardLevel: 'Queen',
  });
  angela.stats.tasksCompleted = 22;
  angela.stats.onTimeCount = 20;
  angela.stats.lateCount = 1;
  angela.stats.categoryCounts = { phone: 14, email: 4 };
  angela.stats.responseSamples = 10;
  angela.stats.totalResponseMinutes = 150;

  const marcus = createPerson({
    name: 'Marcus',
    contact: { email: 'marcus@example.org', phone: '555-0102' },
    skills: ['texting', 'reminders', 'communication'],
    resumeNotes: 'New volunteer, fast responder.',
    experienceYears: 0,
    location: 'Springfield',
    availability: { timeOfDay: 'anytime', currentlyAvailable: true },
    preferredTasks: ['text'],
    cardLevel: '10',
  });
  marcus.stats.tasksCompleted = 5;
  marcus.stats.onTimeCount = 5;
  marcus.stats.categoryCounts = { text: 5 };
  marcus.stats.responseSamples = 5;
  marcus.stats.totalResponseMinutes = 40;

  const sarah = createPerson({
    name: 'Sarah',
    contact: { email: 'sarah@example.org', phone: '555-0103' },
    skills: ['paperwork', 'data entry', 'organization'],
    resumeNotes: 'Office administrator background.',
    experienceYears: 5,
    location: 'Riverton',
    availability: { timeOfDay: 'anytime', currentlyAvailable: true },
    preferredTasks: ['paperwork'],
    cardLevel: 'Jack',
  });
  sarah.stats.tasksCompleted = 12;
  sarah.stats.onTimeCount = 11;
  sarah.stats.lateCount = 1;
  sarah.stats.categoryCounts = { paperwork: 9 };
  sarah.stats.responseSamples = 8;
  sarah.stats.totalResponseMinutes = 100;

  const david = createPerson({
    name: 'David',
    contact: { email: 'david@example.org', phone: '555-0104' },
    skills: ['leadership', 'training', 'project management', 'communication'],
    resumeNotes: 'Former team lead, handles high-trust work.',
    experienceYears: 8,
    location: 'Springfield',
    availability: { timeOfDay: 'anytime', currentlyAvailable: true },
    preferredTasks: ['management', 'field'],
    cardLevel: 'King',
  });
  david.stats.tasksCompleted = 30;
  david.stats.onTimeCount = 29;
  david.stats.lateCount = 1;
  david.stats.categoryCounts = { management: 10, field: 8 };
  david.stats.leadershipTasksCompleted = 6;
  david.stats.responseSamples = 12;
  david.stats.totalResponseMinutes = 90;

  // The exact example from the spec's "Example Workflow" section.
  createTask({
    title: 'Send reminder texts to all volunteers for tomorrow',
    description: 'Send reminder texts to all volunteers for tomorrow.',
    type: 'text',
    skillsNeeded: ['communication'],
    dueDate: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(),
  });

  createTask({
    title: 'Call all volunteers for Saturday event',
    description: 'Call all volunteers for Saturday event.',
    size: 'Medium',
    type: 'phone',
    skillsNeeded: ['communication'],
    dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
  });
}

module.exports = { seedIfEmpty };
