import { ToolError } from './errors';
import { dimensions } from './image';

const groups = {
  JPEG: 'jpeg jpg jpe jfif jif jfi pjpeg',
  PNG: 'png apng',
  WEBP: 'webp',
  GIF: 'gif',
  BMP: 'bmp dib',
  SVG: 'svg',
  HEIC: 'heic heif hif',
  AVIF: 'avif avifs',
  TIFF: 'tif tiff',
  ICO: 'ico cur',
  PSD: 'psd psb',
  JXL: 'jxl',
  JP2: 'jp2 jpf jpx',
  J2K: 'j2k jpc j2c',
  QOI: 'qoi',
  TGA: 'tga vda vst icb',
  PCX: 'pcx',
  DDS: 'dds',
  EXR: 'exr',
  HDR: 'hdr rgbe',
  PNM: 'pbm pgm ppm pam pnm pfm',
  XCF: 'xcf',
  JNG: 'jng',
  MNG: 'mng',
  FARBFELD: 'ff farbfeld',
  DNG: 'dng',
  NEF: 'nef nrw',
  CR2: 'cr2',
  CR3: 'cr3',
  ARW: 'arw',
  ORF: 'orf',
  RAF: 'raf',
  RW2: 'rw2',
  PEF: 'pef',
  SRW: 'srw',
  X3F: 'x3f',
} as const;
export type Input = keyof typeof groups;
const formats = new Map<string, Input>();
for (const key of Object.keys(groups) as Input[])
  for (const suffix of groups[key].split(' ')) formats.set(suffix, key);
export const imageAccept = ['image/*', ...Array.from(formats.keys(), (s) => '.' + s)].join(',');
export function inputFormat(name: string) {
  return formats.get(/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '');
}
export function checkSignature(kind: Input, bytes: Uint8Array) {
  if (bytes.length < 8) throw new ToolError('image');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const s = String.fromCharCode(...bytes.slice(0, 64)),
    tiff = /^(II[\x2a\x2b]\0|MM\0[\x2a\x2b])/.test(s);
  let valid = false;
  switch (kind) {
    case 'GIF':
      valid = /^GIF8[79]a/.test(s) && bytes.length >= 13;
      if (valid) dimensions(v.getUint16(6, true), v.getUint16(8, true));
      break;
    case 'BMP':
      valid = s.startsWith('BM') && bytes.length >= 26;
      if (valid) {
        if (v.getUint32(14, true) === 12) dimensions(v.getUint16(18, true), v.getUint16(20, true));
        else dimensions(v.getInt32(18, true), Math.abs(v.getInt32(22, true)));
      }
      break;
    case 'HEIC':
    case 'AVIF':
    case 'CR3':
      valid =
        s.slice(4, 8) === 'ftyp' &&
        (kind === 'CR3'
          ? s.slice(8, 12) === 'crx '
          : kind === 'AVIF'
            ? /avif|avis/.test(s)
            : /heic|heix|hevc|hevx|mif1|msf1/.test(s));
      break;
    case 'TIFF':
    case 'DNG':
    case 'NEF':
    case 'CR2':
    case 'ARW':
    case 'PEF':
    case 'SRW':
      valid = tiff;
      break;
    case 'RW2':
      valid = s.startsWith('IIU\0');
      break;
    case 'ORF':
      valid = /^(IIRO|MMOR|IIRS)/.test(s);
      break;
    case 'RAF':
      valid = s.startsWith('FUJIFILMCCD-RAW');
      break;
    case 'X3F':
      valid = s.startsWith('FOVb');
      break;
    case 'ICO':
      valid =
        v.getUint16(0) === 0 && [1, 2].includes(v.getUint16(2, true)) && v.getUint16(4, true) > 0;
      break;
    case 'PSD':
      valid = s.startsWith('8BPS') && bytes.length >= 26;
      if (valid) dimensions(v.getUint32(18), v.getUint32(14));
      break;
    case 'JXL':
      valid = v.getUint16(0) === 0xff0a || s.slice(4, 8) === 'JXL ';
      break;
    case 'JP2':
      valid = s.slice(4, 8) === 'jP  ';
      break;
    case 'J2K':
      valid = v.getUint32(0) === 0xff4fff51;
      break;
    case 'QOI':
      valid = s.startsWith('qoif') && bytes.length >= 14;
      if (valid) dimensions(v.getUint32(4), v.getUint32(8));
      break;
    case 'TGA':
      valid =
        bytes.length >= 18 &&
        [0, 1].includes(v.getUint8(1)) &&
        [1, 2, 3, 9, 10, 11].includes(v.getUint8(2)) &&
        [8, 15, 16, 24, 32].includes(v.getUint8(16));
      if (valid) dimensions(v.getUint16(12, true), v.getUint16(14, true));
      break;
    case 'PCX':
      valid = bytes.length >= 128 && bytes[0] === 10 && bytes[2] === 1;
      break;
    case 'DDS':
      valid = s.startsWith('DDS ');
      break;
    case 'EXR':
      valid = v.getUint32(0) === 0x762f3101;
      break;
    case 'HDR':
      valid = /^#\?(RADIANCE|RGBE)/.test(s);
      break;
    case 'PNM':
      valid = /^P[1-7Ff]\s/.test(s);
      break;
    case 'XCF':
      valid = s.startsWith('gimp xcf ');
      break;
    case 'FARBFELD':
      valid = s.startsWith('farbfeld');
      break;
    case 'JNG':
      valid = s.startsWith('\x8bJNG');
      break;
    case 'MNG':
      valid = s.startsWith('\x8aMNG');
      break;
    case 'PNG':
      valid = s.startsWith('\x89PNG\r\n\x1a\n');
      break;
    case 'WEBP':
      valid = s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP';
      break;
  }
  if (!valid) throw new ToolError('image');
}
