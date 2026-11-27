// Best-effort parsing of OCR text from the FRONT of a national ID card.
// Built around Kenyan labels; add labels here for other layouts.
const LABELS = /(SERIAL|NUMBER|NAMES?|SURNAME|DATE|BIRTH|SEX|DISTRICT|PLACE|ISSUE|HOLDER|SIGN|REPUBLIC|JAMHURI|KENYA|NATIONALITY|EXPIRY)/i;

// Text following a label: rest of the same line, otherwise the next line.
function after(lines, label) {
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(label);
    if (!match) continue;
    for (const candidate of [lines[i].slice(match.index + match[0].length), lines[i + 1] || '']) {
      const value = candidate.replace(/[^A-Za-z' -]/g, ' ').replace(/\s+/g, ' ').trim()
        .split(' ').filter((w) => w.length > 1).join(' '); // single letters are usually OCR noise
      if (value && !LABELS.test(value)) return value;
    }
  }
  return '';
}

const DATE = /\b(\d{1,2})\s?[./ -]\s?(\d{1,2})\s?[./ -]\s?((?:19|20)\d{2})\b/g;

export function parseIdText(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const flat = lines.join('\n');

  const idNumber =
    flat.match(/ID\s*(?:NUMBER|NO)\b\D{0,20}?(\d{6,10})\b/i)?.[1] ||
    flat.match(/\b\d{7,8}\b/)?.[0] || '';

  // Cards carry birth and issue dates: the earliest one is the birth date.
  const dob = [...flat.matchAll(DATE)]
    .filter(([, d, m]) => +d >= 1 && +d <= 31 && +m >= 1 && +m <= 12)
    .map(([, d, m, y]) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`)
    .sort()[0] || '';

  const name = after(lines, /FULL\s*NAMES?/i) ||
    [after(lines, /GIVEN\s*NAMES?|OTHER\s*NAMES?/i), after(lines, /SURNAME/i)].filter(Boolean).join(' ');

  const placeOfBirth = after(lines, /(?:DISTRICT|PLACE)\s*OF\s*BIRTH/i);

  const sex = flat.match(/\b(FEMALE|MALE)\b/i)?.[1] || flat.match(/\bSEX\b\W*([MF])\b/i)?.[1] || '';
  const gender = sex ? (/^f/i.test(sex) ? 'Female' : 'Male') : '';

  return { name, idNumber, gender, dob, placeOfBirth };
}

// Cleaners: turn a tapped word/line into a field value ('' = nothing usable).
const LEADING_LABEL = /^\W*(full\s*names?|surname|given\s*names?|other\s*names?|names?|(district|place)\s*of\s*birth)\b/i;
const words = (raw) => raw.replace(LEADING_LABEL, '').replace(/[^A-Za-z' -]/g, ' ').replace(/\s+/g, ' ').trim();

export const cleanId = {
  name: words,
  placeOfBirth: words,
  idNumber: (raw) => parseIdText(raw).idNumber || raw.match(/\d{6,10}/g)?.pop() || '',
  gender: (raw) => (/\b(f|female)\b/i.test(raw) ? 'Female' : /\b(m|male)\b/i.test(raw) ? 'Male' : ''),
  dob: (raw) => parseIdText(raw).dob,
};

// Labels and cleanup rules come from the module's schema, so new form fields
// show up in the scanner with no changes here. `only` limits/orders them.
export function fieldsFromSchema(schema, only) {
  const fields = schema.fields.filter((f) =>
    !f.system && !f.computed && f.editable !== false && !['image', 'file', 'liveSearch', 'password', 'boolean'].includes(f.type));
  const chosen = only ? only.map((key) => fields.find((f) => f.key === key)).filter(Boolean) : fields;
  return chosen.map((f) => ({ key: f.key, label: f.label || f.key, clean: cleanerFor(f) }));
}

function cleanerFor({ key, type, options }) {
  if (key === 'name') return cleanId.name;
  if (key === 'gender') return cleanId.gender;
  if (key === 'national_id_number') return cleanId.idNumber;
  if (key === 'place_of_birth') return cleanId.placeOfBirth;
  if (type === 'date') return cleanId.dob;
  if (type === 'datetime') return (raw) => (cleanId.dob(raw) ? `${cleanId.dob(raw)}T00:00` : '');
  if (type === 'number' || type === 'money') return (raw) => raw.replace(/[^\d.]/g, '');
  if (options) return (raw) => options.find((o) => String(o).toLowerCase() === raw.trim().toLowerCase()) || '';
  return undefined; // keep the text as tapped
}

// Auto-detected ID values, keyed by the schema's column names.
export function detectIdValues(text) {
  const { name, idNumber, gender, dob, placeOfBirth } = parseIdText(text);
  return { name, national_id_number: idNumber, gender, date_of_birth: dob, place_of_birth: placeOfBirth };
}
