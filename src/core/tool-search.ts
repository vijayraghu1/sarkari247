import { byteLimit } from './byte-limit';

const synonyms: Record<string, string> = {
  फोटो: 'photo',
  फ़ोटो: 'photo',
  तस्वीर: 'photo',
  इमेज: 'image',
  साइज: 'size',
  साइज़: 'size',
  छोटा: 'reduce',
  कम: 'reduce',
  kam: 'reduce',
  chota: 'reduce',
  chhota: 'reduce',
  हस्ताक्षर: 'signature',
  सिग्नेचर: 'signature',
  पीडीएफ: 'pdf',
  जेपीजी: 'jpg',
  जोड़ें: 'merge',
  जोड़ना: 'merge',
  जोड़ो: 'merge',
  जोड़े: 'merge',
  मिलाएं: 'merge',
  jodo: 'merge',
  jodna: 'merge',
  jod: 'merge',
  milao: 'merge',
  उम्र: 'age',
  आयु: 'age',
  जन्मतिथि: 'birth',
  जन्म: 'birth',
  तारीख: 'date',
  गिनती: 'count',
  शब्द: 'word',
  वर्ड: 'word',
  पासवर्ड: 'password',
  लॉक: 'lock',
  फॉर्म: 'form',
  फ़ॉर्म: 'form',
  भरें: 'fill',
  भरना: 'fill',
  प्रतिशत: 'percent',
  घुमाएं: 'rotate',
  से: 'to',
  se: 'to',
  केबी: 'kb',
  एमबी: 'mb',
  foto: 'photo',
  pic: 'photo',
  photos: 'photo',
  images: 'image',
  pdfs: 'pdf',
  jpgs: 'jpg',
};
const ignore = new Set(
  'ka ke ki ko kar karo karna kare karke hai me mein में की का के को करें करना और कैसे how can i my a an the please online free for of into'.split(
    ' ',
  ),
);
const vocabulary =
  'compress compressor reduce resize resizer signature merge convert image photo rotate watermark calculator formatter validator'.split(
    ' ',
  );
function correct(word: string) {
  if (word.length < 5 || word.length > 14 || vocabulary.includes(word)) return word;
  for (const candidate of vocabulary) {
    if (Math.abs(word.length - candidate.length) > 1) continue;
    let i = 0;
    while (word[i] === candidate[i]) i++;
    if (word.length === candidate.length) {
      if (
        word.slice(i + 1) === candidate.slice(i + 1) ||
        (word[i] === candidate[i + 1] &&
          word[i + 1] === candidate[i] &&
          word.slice(i + 2) === candidate.slice(i + 2))
      )
        return candidate;
    } else if (
      word.length > candidate.length
        ? word.slice(i + 1) === candidate.slice(i)
        : candidate.slice(i + 1) === word.slice(i)
    )
      return candidate;
  }
  return word;
}
export function searchIntent(raw: string) {
  const value = raw
    .slice(0, 180)
    .normalize('NFC')
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .replace(/पीडीएफ/g, 'pdf')
    .replace(/केबी/g, 'kb')
    .replace(/एमबी/g, 'mb');
  const sizes = [...value.matchAll(/(?:^|\s)(\d+(?:\.\d+)?)\s*(kb|mb)\b/g)];
  const dims = [...value.matchAll(/(?:^|\s)(\d+)\s*(?:x|×|\*|by)\s*(\d+)(?:\s*px)?\b/g)];
  const unit = sizes[0]?.[2] === 'mb' ? 1000000 : 1000;
  const amount = Number(sizes[0]?.[1]);
  const cap =
    sizes.length === 1 && byteLimit(amount, unit) !== null && !/\d\s*(?:-|to)\s*\d/.test(value)
      ? { amount, unit }
      : undefined;
  const width = Number(dims[0]?.[1]),
    height = Number(dims[0]?.[2]);
  const dimensions =
    dims.length === 1 &&
    width > 0 &&
    height > 0 &&
    width <= 8192 &&
    height <= 8192 &&
    width * height <= 12000000
      ? { width, height }
      : undefined;
  const words = (value.match(/[\p{L}\p{M}\d%]+/gu) ?? [])
    .map((w) => (Object.hasOwn(synonyms, w) ? synonyms[w]! : correct(w)))
    .filter((w) => !ignore.has(w));
  const pdf = words.indexOf('pdf'),
    image = words.findIndex((w) => /^(photo|image|picture|png|jpg|jpeg|webp)$/.test(w));
  const has = (s: string) => words.includes(s);
  let id = '';
  const word = words.findIndex((w) => ['word', 'docx', 'doc'].includes(w));
  if (
    pdf >= 0 &&
    [
      'clean',
      'cleaner',
      'metadata',
      'meta',
      'link',
      'links',
      'hyperlink',
      'hyperlinks',
      'xmp',
      'comments',
      'attachments',
      'bookmarks',
    ].some(has) &&
    !has('password')
  )
    id = 'T30';
  else if (
    (pdf >= 0 || has('encrypt')) &&
    ['protect', 'encrypt', 'password', 'lock', 'secure'].some(has) &&
    !['unlock', 'remove', 'decrypt', 'forgot', 'reset'].some(has)
  )
    id = 'T29';
  else if (
    has('form') ||
    has('forms') ||
    has('fillable') ||
    has('acroform') ||
    (pdf >= 0 && has('fill'))
  )
    id = 'T28';
  else if (pdf >= 0 && (has('edit') || has('editor') || has('editing'))) id = 'T24';
  else if (pdf >= 0 && word >= 0) id = word < pdf ? 'T27' : 'T26';
  else if (pdf >= 0 && image >= 0 && !has('ocr') && !has('text')) id = pdf < image ? 'T20' : 'T07';
  else if (has('check') || has('checker')) id = has('json') ? 'T17' : 'T11';
  else if (pdf >= 0 && has('merge')) id = 'T05';
  else if (pdf >= 0 && (sizes.length || has('reduce'))) id = 'T19';
  else if (
    pdf < 0 &&
    !has('text') &&
    (image >= 0 || has('signature') || sizes.length || dims.length)
  ) {
    if (dims.length || (has('resize') && !sizes.length)) id = 'T02';
    else if (sizes.length || has('reduce') || has('compress') || has('size')) id = 'T01';
    else if (has('to') && words.some((w) => ['jpg', 'jpeg', 'webp', 'png'].includes(w))) id = 'T04';
  }
  if (has('birth') || has('dob')) id = 'T13';
  const terms = words.filter((w) => w !== 'to');
  return {
    id,
    cap,
    dimensions,
    terms,
    empty: !raw.trim(),
    png: has('png') && !has('jpg') && !has('jpeg'),
  };
}
export type Intent = ReturnType<typeof searchIntent>;
export function toolScore(intent: Intent, id: string, name: string, keywords: string) {
  if (intent.empty) return 1;
  if (intent.id) return intent.id === id ? 100 : 0;
  if (!intent.terms.length) return 0;
  const title = name.toLowerCase();
  const haystack = title + ' ' + keywords.toLowerCase();
  let score = 1;
  for (const word of intent.terms) {
    if (!haystack.includes(word)) return 0;
    if (title.includes(word)) score += 2;
  }
  return title === intent.terms.join(' ') ? 100 : score;
}
