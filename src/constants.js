// Card levels, in ascending order of trust/capability.
const CARD_LEVELS = ['Joker', '10', 'Jack', 'Queen', 'King', 'Ace'];

const LEVEL_RANK = CARD_LEVELS.reduce((map, level, i) => {
  map[level] = i;
  return map;
}, {});

const TASK_SIZES = ['Small', 'Medium', 'Large', 'Emergency'];

const TASK_TYPES = ['email', 'text', 'phone', 'field', 'paperwork', 'management'];

// Minimum level required to even be considered for a task size, and the
// "ideal" levels called out in the spec as the best match.
const TASK_SIZE_RULES = {
  Small: { minLevel: 'Joker', idealLevels: ['Joker', '10', 'Jack'] },
  Medium: { minLevel: 'Jack', idealLevels: ['Jack', 'Queen', 'King'] },
  Large: { minLevel: 'Queen', idealLevels: ['Queen', 'King', 'Ace'] },
  Emergency: { minLevel: 'King', idealLevels: ['King', 'Ace'] },
};

// Sensitive tasks require a person who has earned real trust, regardless of
// what the task's size would otherwise allow.
const SENSITIVE_MIN_LEVEL = 'Queen';

const TASK_WALL_COLUMNS = [
  'New',
  'Assigned',
  'Accepted',
  'In Progress',
  'Completed',
  'Late',
  'Needs Help',
];

const TASK_ACTIONS = [
  'accept',
  'decline',
  'complete',
  'needHelp',
  'reassign',
  'note',
  'proof',
];

module.exports = {
  CARD_LEVELS,
  LEVEL_RANK,
  TASK_SIZES,
  TASK_TYPES,
  TASK_SIZE_RULES,
  SENSITIVE_MIN_LEVEL,
  TASK_WALL_COLUMNS,
  TASK_ACTIONS,
};
