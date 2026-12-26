import face0 from '@fontsource/roboto/files/roboto-latin-400-normal.woff2?inline';
import face1 from '@fontsource/roboto/files/roboto-latin-700-normal.woff2?inline';
import face2 from '@fontsource/open-sans/files/open-sans-latin-400-normal.woff2?inline';
import face3 from '@fontsource/open-sans/files/open-sans-latin-700-normal.woff2?inline';
import face4 from '@fontsource/lato/files/lato-latin-400-normal.woff2?inline';
import face5 from '@fontsource/lato/files/lato-latin-700-normal.woff2?inline';
import face6 from '@fontsource/montserrat/files/montserrat-latin-400-normal.woff2?inline';
import face7 from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff2?inline';
import face8 from '@fontsource/poppins/files/poppins-latin-400-normal.woff2?inline';
import face9 from '@fontsource/poppins/files/poppins-latin-700-normal.woff2?inline';
import face10 from '@fontsource/merriweather/files/merriweather-latin-400-normal.woff2?inline';
import face11 from '@fontsource/merriweather/files/merriweather-latin-700-normal.woff2?inline';
import face12 from '@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff2?inline';
import face13 from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?inline';
import face14 from '@fontsource/roboto-mono/files/roboto-mono-latin-400-normal.woff2?inline';
import face15 from '@fontsource/roboto-mono/files/roboto-mono-latin-700-normal.woff2?inline';
import face16 from '@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff2?inline';
import face17 from '@fontsource/noto-serif-devanagari/files/noto-serif-devanagari-devanagari-400-normal.woff2?inline';
import face18 from '@fontsource/noto-serif-devanagari/files/noto-serif-devanagari-latin-400-normal.woff2?inline';
import face19 from '@fontsource/hind/files/hind-devanagari-400-normal.woff2?inline';
import face20 from '@fontsource/hind/files/hind-latin-400-normal.woff2?inline';
import face21 from '@fontsource/mukta/files/mukta-devanagari-400-normal.woff2?inline';
import face22 from '@fontsource/mukta/files/mukta-latin-400-normal.woff2?inline';
import face23 from '@fontsource/kalam/files/kalam-devanagari-400-normal.woff2?inline';
import face24 from '@fontsource/kalam/files/kalam-latin-400-normal.woff2?inline';
import face25 from '@fontsource/tiro-devanagari-hindi/files/tiro-devanagari-hindi-devanagari-400-normal.woff2?inline';
import face26 from '@fontsource/tiro-devanagari-hindi/files/tiro-devanagari-hindi-latin-400-normal.woff2?inline';
const faces: string[][] = [
  ['Roboto', face0],
  ['Roboto Bold', face1],
  ['Open Sans', face2],
  ['Open Sans Bold', face3],
  ['Lato', face4],
  ['Lato Bold', face5],
  ['Montserrat', face6],
  ['Montserrat Bold', face7],
  ['Poppins', face8],
  ['Poppins Bold', face9],
  ['Merriweather', face10],
  ['Merriweather Bold', face11],
  ['Playfair Display', face12],
  ['Playfair Display Bold', face13],
  ['Roboto Mono', face14],
  ['Roboto Mono Bold', face15],
  ['Dancing Script', face16],
  ['Noto Serif Devanagari', face17, face18],
  ['Hind', face19, face20],
  ['Mukta', face21, face22],
  ['Kalam', face23, face24],
  ['Tiro Devanagari Hindi', face25, face26],
];
const selectors = () =>
  ['ink-font', 'object-font'].map((id) => document.getElementById(id) as HTMLSelectElement);
const custom = new Set<FontFace>();
let generation = 0;
let ready: Promise<void> | undefined;
function register(name: string, id: string, group: string) {
  for (const select of selectors()) {
    let section = Array.from(select.querySelectorAll('optgroup')).find((el) => el.label === group);
    if (!section) {
      section = document.createElement('optgroup');
      section.label = group;
      select.append(section);
    }
    const option = new Option(name, id);
    option.style.fontFamily = id;
    section.append(option);
  }
}
export function loadTypefaces() {
  ready ??= Promise.allSettled(
    faces.map(async ([name, ...urls]) => {
      const id = 'PDFX' + name!.replaceAll(' ', '');
      const fonts = await Promise.all(
        urls.map((url) => {
          const data = Uint8Array.from(atob(url.split(',')[1]!), (c) => c.charCodeAt(0));
          return new FontFace(id, data).load();
        }),
      );
      return { id, fonts, name: name! };
    }),
  ).then((rows) => {
    for (const row of rows) {
      if (row.status === 'rejected') continue;
      const { id, fonts, name } = row.value;
      fonts.forEach((face) => document.fonts.add(face));
      register(name, id, fonts.length > 1 ? 'Hindi & English' : 'English');
    }
  });
  return ready;
}
export function clearDeviceFonts() {
  generation++;
  for (const face of custom) document.fonts.delete(face);
  custom.clear();
  for (const select of selectors()) select.querySelector('optgroup[label="My fonts"]')?.remove();
}
export function setupFontPickers() {
  for (const select of selectors()) {
    const prefix = select.id.split('-')[0];
    const button = document.getElementById(prefix + '-load-font') as HTMLButtonElement;
    const message = document.getElementById(prefix + '-info')!;
    button.onclick = () => {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.ttf,.otf,.woff,.woff2';
      const session = generation;
      const target = select.closest('dialog');
      picker.onchange = async () => {
        const file = picker.files?.[0];
        if (!file || session !== generation) return;
        if (
          custom.size >= 8 ||
          !file.size ||
          file.size > 8000000 ||
          !/[.](ttf|otf|woff2?)$/i.test(file.name)
        ) {
          message.textContent =
            'Choose a TTF, OTF, WOFF or WOFF2 file up to 8 MB. Up to eight fonts per session.';
          return;
        }
        button.disabled = true;
        try {
          const id = 'PDFXUser' + crypto.randomUUID().replaceAll('-', '');
          const face = await new FontFace(id, await file.arrayBuffer()).load();
          if (session !== generation || (target && !target.open)) return;
          document.fonts.add(face);
          custom.add(face);
          register(file.name, id, 'My fonts');
          select.value = id;
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        } catch {
          if (session === generation)
            message.textContent = 'Cannot read this font. Choose a different font file.';
        } finally {
          button.disabled = false;
        }
      };
      picker.click();
    };
  }
}
