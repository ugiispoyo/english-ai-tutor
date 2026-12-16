export interface VerbForms {
  base: string;
  past: string;
  participle: string;
  thirdPerson: string;
}

const rows = [
  ['go', 'went', 'gone', 'goes'],
  ['come', 'came', 'come', 'comes'],
  ['see', 'saw', 'seen', 'sees'],
  ['eat', 'ate', 'eaten', 'eats'],
  ['drink', 'drank', 'drunk', 'drinks'],
  ['speak', 'spoke', 'spoken', 'speaks'],
  ['write', 'wrote', 'written', 'writes'],
  ['read', 'read', 'read', 'reads'],
  ['take', 'took', 'taken', 'takes'],
  ['give', 'gave', 'given', 'gives'],
  ['get', 'got', 'gotten', 'gets'],
  ['make', 'made', 'made', 'makes'],
  ['know', 'knew', 'known', 'knows'],
  ['think', 'thought', 'thought', 'thinks'],
  ['understand', 'understood', 'understood', 'understands'],
  ['find', 'found', 'found', 'finds'],
  ['buy', 'bought', 'bought', 'buys'],
  ['bring', 'brought', 'brought', 'brings'],
  ['teach', 'taught', 'taught', 'teaches'],
  ['catch', 'caught', 'caught', 'catches'],
  ['run', 'ran', 'run', 'runs'],
  ['swim', 'swam', 'swum', 'swims'],
  ['drive', 'drove', 'driven', 'drives'],
  ['ride', 'rode', 'ridden', 'rides'],
  ['break', 'broke', 'broken', 'breaks'],
  ['choose', 'chose', 'chosen', 'chooses'],
  ['begin', 'began', 'begun', 'begins'],
  ['forget', 'forgot', 'forgotten', 'forgets'],
  ['wear', 'wore', 'worn', 'wears'],
  ['sing', 'sang', 'sung', 'sings'],
  ['fall', 'fell', 'fallen', 'falls'],
  ['feel', 'felt', 'felt', 'feels'],
  ['leave', 'left', 'left', 'leaves'],
  ['lose', 'lost', 'lost', 'loses'],
  ['meet', 'met', 'met', 'meets'],
  ['send', 'sent', 'sent', 'sends'],
  ['build', 'built', 'built', 'builds'],
  ['sleep', 'slept', 'slept', 'sleeps'],
  ['keep', 'kept', 'kept', 'keeps'],
  ['hear', 'heard', 'heard', 'hears'],
  ['tell', 'told', 'told', 'tells'],
  ['say', 'said', 'said', 'says'],
  ['sell', 'sold', 'sold', 'sells'],
  ['pay', 'paid', 'paid', 'pays'],
  ['put', 'put', 'put', 'puts'],
  ['cut', 'cut', 'cut', 'cuts'],
  ['hurt', 'hurt', 'hurt', 'hurts'],
  ['let', 'let', 'let', 'lets'],
  ['have', 'had', 'had', 'has'],
  ['do', 'did', 'done', 'does'],
  ['work', 'worked', 'worked', 'works'],
  ['play', 'played', 'played', 'plays'],
  ['like', 'liked', 'liked', 'likes'],
  ['want', 'wanted', 'wanted', 'wants'],
  ['need', 'needed', 'needed', 'needs'],
  ['study', 'studied', 'studied', 'studies'],
  ['watch', 'watched', 'watched', 'watches'],
  ['finish', 'finished', 'finished', 'finishes'],
  ['help', 'helped', 'helped', 'helps'],
  ['call', 'called', 'called', 'calls'],
  ['open', 'opened', 'opened', 'opens'],
  ['close', 'closed', 'closed', 'closes'],
  ['visit', 'visited', 'visited', 'visits'],
  ['fix', 'fixed', 'fixed', 'fixes'],
  ['use', 'used', 'used', 'uses'],
  ['live', 'lived', 'lived', 'lives'],
  ['agree', 'agreed', 'agreed', 'agrees'],
  ['receive', 'received', 'received', 'receives'],
  ['review', 'reviewed', 'reviewed', 'reviews'],
  ['discuss', 'discussed', 'discussed', 'discusses'],
  ['explain', 'explained', 'explained', 'explains'],
  ['start', 'started', 'started', 'starts'],
  ['arrive', 'arrived', 'arrived', 'arrives'],
] as const;

export const verbDictionary: VerbForms[] = rows.map(([base, past, participle, thirdPerson]) => ({
  base,
  past,
  participle,
  thirdPerson,
}));

const byForm = new Map<string, VerbForms[]>();

for (const verb of verbDictionary) {
  const forms = new Set([verb.base, verb.past, verb.participle, verb.thirdPerson]);

  for (const form of forms) {
    const existing = byForm.get(form) ?? [];

    existing.push(verb);

    byForm.set(form, existing);
  }
}

export function findVerb(value: string): VerbForms | null {
  const candidates = byForm.get(value.toLowerCase()) ?? [];

  // Ambiguous dictionary forms must not be guessed.
  return candidates.length === 1 ? candidates[0] : null;
}

export const countablePluralNouns = new Set([
  'people',
  'children',
  'books',
  'cars',
  'students',
  'questions',
  'answers',
  'chairs',
  'bottles',
  'problems',
  'tasks',
  'friends',
  'mistakes',
  'apples',
  'employees',
]);

export const uncountableNouns = new Set([
  'water',
  'information',
  'furniture',
  'equipment',
  'advice',
  'homework',
  'traffic',
  'luggage',
]);

export const singularSubjects = new Set([
  'brother',
  'sister',
  'father',
  'mother',
  'friend',
  'teacher',
  'student',
  'manager',
  'developer',
  'engineer',
  'child',
  'dog',
  'cat',
]);
