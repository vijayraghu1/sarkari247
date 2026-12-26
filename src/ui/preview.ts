import { attachResults } from './results';
import { attachSupport } from './support';
import { address, currentView, updatePage } from './search-page';
import { viewFor } from '../content/search';
import { attachAge } from './age';
import { attachDifference } from './date-difference';
import { attachJson } from './json';
import { attachPercentage } from './percentage';
import { attachUnits } from './units';
import { attachPdfDesk } from './pdf-desk';
import { pdfModes, type PdfMode } from '../core/pdf-pages';
import { attachPhotoPdf } from './photo-pdf';
import { attachWordPdf } from './word-pdf';
import { attachForm } from './form-desk';
import { attachProtect } from './protect';
import { searchIntent, toolScore } from '../core/tool-search';
import { storedIds } from './logic';
import { attachWorkspace } from './workspace';
import { attachTextDesk } from './text-desk';
import { attachShared, sharedMode } from './shared';
let shared = sharedMode();
const support = attachSupport(() => shared);
const one = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const all = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector));
const search = one<HTMLInputElement>('#search');
const cards = all('.card');
const heading = one('#heading');
const expand = one('#expand');
const home = one('#home');
const nav = one('#navigation');
const burger = one('.hamburger');
const dialog = one<HTMLDialogElement>('#about');
const favoriteIds = cards.map((c) => c.dataset['id']!);
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const save = (key: string, val: string) => {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch {
    return false;
  }
};
const favorites = new Set(shared ? [] : storedIds(read('s247.favorites'), favoriteIds));
const pressed = (el: HTMLElement, state: boolean) => el.setAttribute('aria-pressed', String(state));
type LibraryMode = 'featured' | 'all' | 'favorites';
let category = 'All',
  mode: LibraryMode = 'featured';
let remembered = true;
// Keep query text out of URLs, history.state and persistent browser storage.
type LibraryState = { query: string; category: string; mode: LibraryMode; scroll: number };
const entries = new Map<number, LibraryState>();
let nextEntry = 0;
function rememberLibrary() {
  if (home.hidden) return;
  const key = ++nextEntry;
  history.replaceState({ shared, libraryKey: key }, '');
  entries.set(key, { query: search.value, category, mode, scroll: window.scrollY });
  if (entries.size > 25) entries.delete(entries.keys().next().value!);
}
const categoryName = (value: string) => (value === 'Image' ? 'Images' : value);
function syncMore() {
  const more = one('[data-opens="more"]');
  more.classList.toggle(
    'active',
    !all('.filters > .pill[data-filter]').some(
      (el) => el.dataset['filter'] === category && el.offsetWidth > 0,
    ),
  );
}
window.matchMedia('(max-width: 61rem)').addEventListener('change', syncMore);
function ranked(text: string) {
  const intent = searchIntent(text);
  return cards
    .map((card, i) => {
      const { id, name, aliases, group } = card.dataset;
      return {
        card,
        i,
        score: toolScore(
          intent,
          id!,
          name!,
          [aliases, group, card.querySelector('.caption')!.textContent].join(' '),
        ),
      };
    })
    .sort((a, b) => b.score - a.score);
}
function render() {
  const q = search.value.trim();
  one('#clear-search').hidden = !search.value;
  let count = 0;
  const grid = one('#cards');
  ranked(q).forEach(({ card, i, score }, position) => {
    if (grid.children[position] !== card) grid.insertBefore(card, grid.children[position] ?? null);
    const favorite = favorites.has(card.dataset['id']!);
    const group = card.dataset['group'];

    const isCategory =
      category === 'All' ||
      category === group ||
      (category === 'Converters' && card.dataset['converter'] === 'yes');
    const shown =
      (q || card.dataset['id'] !== 'Studio' || favorite) &&
      isCategory &&
      (mode !== 'favorites' || favorite) &&
      (mode !== 'featured' || Boolean(q) || i < 8) &&
      score > 0;
    pressed(card.querySelector('.favorite')!, favorite);
    card.hidden = !shown;
    if (shown) count++;
  });
  all('[data-filter]').forEach((el) => pressed(el, category === el.dataset['filter']));
  syncMore();
  const personal = mode === 'favorites';
  const scope = personal ? 'Favorites' : category === 'All' ? '' : categoryName(category);
  search.placeholder = scope ? 'Search ' + scope + '...' : 'Search tools…';
  search.setAttribute('aria-label', scope ? 'Search ' + scope : 'Search tools');
  heading.textContent = q
    ? (scope || 'Search results') + ' (' + count + ')'
    : personal
      ? 'Favorites'
      : category !== 'All'
        ? category +
          (['Converters', 'Calculators', 'Documents', 'Utilities'].includes(category)
            ? ''
            : ' tools')
        : mode === 'all'
          ? count + ' tools'
          : 'Featured tools';
  one('#personal').hidden = !personal;
  one('#personal').textContent = shared
    ? 'Favorites disappear when you clear this shared session.'
    : remembered
      ? 'Starred tools are saved in this browser. Select a star again to remove it.'
      : 'Favorites are available for this tab only.';
  expand.hidden = mode === 'all' && category === 'All' && !q;
  one('.empty').hidden = count !== 0;
  one('.empty p').textContent =
    q && scope
      ? 'No matches in ' + scope + '. Try All tools or another search.'
      : personal
        ? 'No favorites yet. Star a tool to save it here.'
        : 'No matching tools. Try a different search or category.';
}
function setCategory(value: string) {
  category = value;
  mode = 'all';
  render();
}
function closeMenus() {
  for (const button of all('[data-opens]')) {
    button.setAttribute('aria-expanded', 'false');
    one('#' + button.dataset['opens']).hidden = true;
  }
}
function mobileMenu(show: boolean) {
  nav.classList.toggle('open', show);
  burger.setAttribute('aria-expanded', String(show));
}
burger.onclick = () => {
  closeMenus();
  mobileMenu(!nav.classList.contains('open'));
  if (nav.classList.contains('open')) one('#navigation button').focus();
};
all('[data-opens]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const target = one('#' + btn.dataset['opens']);
      const show = target.hidden;
      closeMenus();
      target.hidden = !show;
      btn.setAttribute('aria-expanded', String(show));
    }),
);
document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  if (!event.target.closest('[data-opens]')) closeMenus();
  if (!event.target.closest('.hamburger,[data-opens],#directory')) mobileMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
  }
  if (event.key === 'Escape') {
    const active = document.querySelector<HTMLElement>('[data-opens][aria-expanded=true]');
    if (active) {
      closeMenus();
      active.focus();
    } else if (nav.classList.contains('open')) {
      mobileMenu(false);
      burger.focus();
    }
  }
});
function current(path: string) {
  for (const tab of all('.desk-tab')) {
    if (
      tab.getAttribute('href') === address(path) ||
      (path === '#workspace' && tab.getAttribute('href') === path)
    )
      tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  for (const a of all('.bottom a, #navigation a')) {
    if (a.getAttribute('href') === (path === '#tools' ? '/tools/' : path))
      a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}
const recent: string[] = [];
let flow: string[] = [];
function track(path: string) {
  const active = cards.find(
    (card) => card.querySelector('a.details')?.getAttribute('href') === address(path),
  );
  const id = active?.dataset['id'] ?? '';
  if (id && !shared) {
    const i = recent.indexOf(id);
    if (i >= 0) recent.splice(i, 1);
    recent.unshift(id);
    recent.length = Math.min(6, recent.length);
  }
  const bar = one('#progress');
  bar.hidden = !flow.includes(id);
  if (!bar.hidden) {
    const steps = one('#flow-steps');
    steps.replaceChildren();
    flow.forEach((step, i) => {
      const card = one('.card[data-id="' + step + '"]');
      const label = document.createElement('a');

      label.setAttribute('href', card.querySelector('a.details')!.getAttribute('href')!);
      if (step === id) label.setAttribute('aria-current', 'step');
      label.textContent = i + 1 + '. ' + card.dataset['name'];
      steps.append(label);
    });
  }
}
one('#flow-end').onclick = () => {
  flow = [];
  files.setWorkflow(false);
  one('#progress').hidden = true;
};
function changePage(path: string, directEntry = false) {
  closeMenus();
  mobileMenu(false);
  const desk =
    path === '#workspace' ||
    path === '#compress' ||
    path === '#resize' ||
    path === '#crop' ||
    path === '#convert' ||
    path === '#check';
  files.setWorkflow(flow[0] === 'T03');
  if (desk) files.mode(path);
  else files.leaveChecker();
  const text = path === '#text' || path === '#count';
  const pdf = path === '#images-pdf';
  const docx = path === '#word-pdf';
  const filling = path === '#pdf-form';
  const protecting = path === '#protect-pdf';
  const cleaning = path === '#pdf-cleaner';
  one('#pdf-cleaner').hidden = !cleaning;
  if (cleaning) void openCleaner();
  else cleaner?.reset();
  one('#protect-pdf').hidden = !protecting;
  if (!protecting) protectDesk.leave();
  one('#pdf-form').hidden = !filling;
  if (!filling) formDesk.stop();
  else formDesk.show();
  one('#word-pdf').hidden = !docx;
  if (!docx) wordPdf.stop();
  one('#images-pdf').hidden = !pdf;
  const age = path === '#age';
  one('#age').hidden = !age;
  if (age) ageDesk.show();
  const difference = path === '#date-difference';
  one('#date-difference').hidden = !difference;
  const units = path === '#unit-converter';
  one('#unit-converter').hidden = !units;
  const percent = path === '#percentage';
  one('#percentage').hidden = !percent;
  const json = path === '#json';
  one('#json').hidden = !json;
  const pdfView = path.slice(1) as PdfMode;
  const editing = Object.hasOwn(pdfModes, pdfView);
  one('#pages-desk').hidden = !editing;
  if (editing) pdfDesk.show(pdfView);
  else pdfDesk.stop();
  home.hidden =
    cleaning ||
    protecting ||
    filling ||
    docx ||
    editing ||
    json ||
    percent ||
    desk ||
    text ||
    pdf ||
    age ||
    difference ||
    units;
  one('#workspace').hidden = !desk;
  one('#text').hidden = !text;
  switchTool.hidden = !home.hidden;
  if (quick.open) quick.close();
  updatePage(path);
  support();
  track(path);
  one('#session-hub').hidden = path !== '#workspace';
  one('#saved-panel').hidden = shared;
  if (path === '#workspace') results.show(recent.map((id) => one('.card[data-id="' + id + '"]')));
  current(path);
  if (home.hidden) {
    window.scrollTo(0, 0);
    one(
      cleaning
        ? '#clean-title'
        : protecting
          ? '#protect-title'
          : filling
            ? '#form-title'
            : docx
              ? '#word-title'
              : editing
                ? '#pages-title'
                : json
                  ? '#json-title'
                  : percent
                    ? '#pct-title'
                    : units
                      ? '#unit-title'
                      : difference
                        ? '#diff-title'
                        : age
                          ? '#age-title'
                          : pdf
                            ? '#pdf-title'
                            : text
                              ? '#text-title'
                              : '#workspace-heading',
    ).focus({
      preventScroll: true,
    });
    return;
  }
  search.value = '';
  category = 'All';
  mode = path === '#favorites' ? 'favorites' : path === '#tools' ? 'all' : 'featured';
  render();
  if ((path === '#tools' && !directEntry) || path === '#favorites') one('#tools').scrollIntoView();
  else if (path === '#workflows') {
    showFlows(true);
    one('#workflows').scrollIntoView();
  } else window.scrollTo(0, 0);
}
function navigate(path: string) {
  const view = path || '/';
  const target = address(view);
  if (location.pathname + location.hash !== target) {
    rememberLibrary();
    history.pushState({ shared }, '', target);
  }
  changePage(view);
}
function restorePage(directEntry = false) {
  const view = currentView();
  if (
    location.hash &&
    view === location.hash &&
    address(view) !== location.pathname + location.hash
  )
    history.replaceState({ shared }, '', address(view));
  const cached = !directEntry && entries.get(history.state?.libraryKey);
  changePage(view, directEntry);
  if (cached && !home.hidden) {
    search.value = cached.query;
    category = cached.category;
    mode = cached.mode;
    render();
    current(mode === 'all' ? '#tools' : view);
    window.scrollTo(0, cached.scroll);
  }
}
window.addEventListener('popstate', () => restorePage());
one('.skip').onclick = (event) => {
  event.preventDefault();
  one('#main').focus();
  one('#main').scrollIntoView();
};
document.addEventListener('click', (event) => {
  if (
    event.defaultPrevented ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element)
  )
    return;
  const link = event.target.closest('a:not(.skip):not([download])');
  const href = link?.getAttribute('href');
  if (!href || (!href.startsWith('#') && href !== '/' && !href.startsWith('/tools/'))) return;
  event.preventDefault();
  const input = link?.closest('#quick-list')
    ? query.value
    : link?.closest('#cards')
      ? search.value
      : '';
  const view = href.startsWith('#') ? href : viewFor(href);
  if (link?.closest('#flow-steps') && !one('#workspace').hidden && files.forward(view)) return;
  navigate(view);
  if (input) {
    const intent = searchIntent(input);
    if (view === '#resize' || view === '#compress') files.suggest(intent);
    if (view === '#pdfImages' && !pdfDesk.hasFiles() && intent.id === 'T20') {
      const format = one<HTMLSelectElement>('#pages-type');
      format.value = intent.png ? 'png' : intent.terms.includes('webp') ? 'webp' : 'jpeg';
      format.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (
      view === '#compressPdf' &&
      !pdfDesk.hasFiles() &&
      intent.cap &&
      Number.isInteger((intent.cap.amount * intent.cap.unit) / 1000) &&
      intent.cap.amount * intent.cap.unit <= 30000000
    ) {
      one<HTMLSelectElement>('#pages-unit').value = 'KB';
      one<HTMLInputElement>('#pages-target').value = String(
        (intent.cap.amount * intent.cap.unit) / 1000,
      );
      one<HTMLInputElement>('#pages-target').dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
});
const switchTool = one('#switch-tool');
const quick = one<HTMLDialogElement>('#quick-tools');
const query = one<HTMLInputElement>('#quick-query');
const list = one('#quick-list');
function quickResults() {
  list.replaceChildren();
  const results = ranked(query.value);
  const recentRank = (card: HTMLElement) =>
    recent.includes(card.dataset['id']!) ? recent.indexOf(card.dataset['id']!) : 10;
  const useRecent = !query.value.trim() && recent.length > 1 && !shared;
  one('#quick-recent').hidden = !useRecent;
  if (useRecent) results.sort((a, b) => recentRank(a.card) - recentRank(b.card));
  for (const { card, score } of results) {
    const { name, group } = card.dataset;
    const link = card.querySelector<HTMLAnchorElement>('a.details');
    if (!link || !score) continue;
    if (
      link.pathname === location.pathname &&
      !(
        card.dataset['id'] === 'T20' &&
        !pdfDesk.hasFiles() &&
        /\b(?:jpe?g|png|webp)\b/i.test(query.value)
      )
    )
      continue;
    const item = document.createElement('a');
    item.href = link.pathname;
    item.append(link.querySelector('.tile')!.cloneNode(true), name!);
    const label = document.createElement('small');
    label.textContent = group!;
    item.append(label);
    list.append(item);
  }
  list.scrollTop = 0;
  const count = list.childElementCount;
  one('#quick-count').textContent = count
    ? count + (count === 1 ? ' tool' : ' tools') + ' · Use ↑ and ↓ to navigate'
    : 'No matching tools. Try another search.';
}
query.oninput = quickResults;
one('#quick-close').onclick = () => quick.close();
list.onclick = () => quick.close();
quick.onclose = () => {
  query.value = '';
  list.replaceChildren();
};
quick.onkeydown = (event) => {
  if (event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    quick.close();
    return;
  }
  const links = all('#quick-list a');
  if (event.key === 'Enter' && event.target === query) {
    event.preventDefault();
    links[0]?.click();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const index = links.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? links.length - 1 : index - 1;
    (links[next] ?? query).focus();
  }
};
switchTool.onclick = openSearch;
function openSearch() {
  if (home.hidden) {
    mobileMenu(false);
    closeMenus();
    quickResults();
    quick.showModal();
    query.focus();
    return;
  }
  closeMenus();
  mobileMenu(false);
  search.scrollIntoView({ block: 'center' });
  search.focus();
  search.select();
}
one('[data-search]').onclick = openSearch;

all('[data-category]').forEach(
  (btn) =>
    (btn.onclick = () => {
      navigate('#tools');
      setCategory(btn.dataset['category']!);
    }),
);
all('[data-filter]').forEach(
  (btn) =>
    (btn.onclick = () => {
      const filter = btn.dataset['filter']!;
      if (mode === 'favorites') {
        history.replaceState({ shared }, '', '/tools/');
        updatePage('#tools');
      }
      setCategory(filter);
      current('#tools');
      if (btn.closest('#more')) one('[data-opens="more"]').focus();
    }),
);
all('[data-view]').forEach(
  (btn) =>
    (btn.onclick = () => {
      one('#cards').classList.toggle('list', btn.dataset['view'] === 'list');
      all('[data-view]').forEach((el) => pressed(el, el === btn));
    }),
);
search.oninput = render;
const clearSearch = () => {
  search.value = '';
  search.focus();
  render();
};
one('#clear-search').onclick = clearSearch;
search.onkeydown = (event) => {
  if (event.isComposing) return;
  if (event.key === 'Escape' && search.value) {
    event.preventDefault();
    clearSearch();
    return;
  }
  if (event.key === 'ArrowDown' || (event.key === 'Enter' && search.value.trim())) {
    const results = all('.card:not([hidden]) .details');
    if (results.length === 1 && event.key === 'Enter') {
      event.preventDefault();
      results[0]!.click();
      return;
    }
    if (results.length) {
      event.preventDefault();
      results[0]!.focus();
      return;
    }
  }
  if (event.key === 'Enter') {
    one('#tools').scrollIntoView();
    document
      .querySelector<HTMLElement>('.card:not([hidden]) .details, .empty:not([hidden]) button')
      ?.focus();
  }
};
const theme = one('#theme');
pressed(theme, document.documentElement.dataset['theme'] === 'dark');
theme.onclick = () => {
  const dark = document.documentElement.dataset['theme'] !== 'dark';
  document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
  pressed(theme, dark);
  if (!shared) save('s247.theme', dark ? 'dark' : 'light');
};
function info(tag: string, title: string, description: string, steps: string[] = [], file = false) {
  one('#tag').textContent = tag;
  one('#dialog-title').textContent = title;
  one('#message').textContent = description;
  one('#steps').replaceChildren(
    ...steps.map((step) => {
      const li = document.createElement('li');
      li.textContent = step;
      return li;
    }),
  );
  one('#action').textContent = file ? 'Open file size check' : 'Browse all tools';
  one('#action').onclick = () => {
    dialog.close();
    navigate(file ? '#workspace' : '#tools');
  };
  dialog.showModal();
}
one('.dismiss').onclick = () => dialog.close();
dialog.onclick = (event) => {
  if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  }
};
for (const card of cards) {
  const id = card.dataset['id']!;
  card.querySelector<HTMLElement>('.favorite')!.onclick = () => {
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    remembered = !shared && save('s247.favorites', JSON.stringify([...favorites]));
    render();
    if (card.hidden)
      document
        .querySelector<HTMLElement>('.card:not([hidden]) .favorite, .empty:not([hidden]) button')
        ?.focus();
  };
}
function showFlows(show: boolean) {
  all('.flow').forEach((el, i) => (el.hidden = i >= 3 && !show));
  const toggle = one('#workflow-toggle');
  toggle.textContent = show ? 'Show less' : 'View all';
  toggle.setAttribute('aria-expanded', String(show));
}
one('#workflow-toggle').onclick = () =>
  showFlows(one('#workflow-toggle').getAttribute('aria-expanded') !== 'true');
all('.flow').forEach(
  (btn) =>
    (btn.onclick = () => {
      flow = btn.dataset['steps']!.split(',');
      one('#flow-title').textContent = btn.querySelector('span')!.firstChild!.textContent!.trim();
      if (btn.dataset['steps'] === 'T05,T08,T06') {
        navigate('#merge');
        return;
      }
      if (btn.dataset['steps'] === 'T07,T08') {
        navigate('#images-pdf');
        return;
      }
      if (btn.dataset['steps']?.startsWith('T03,') && btn.dataset['steps'].endsWith(',T11')) {
        navigate('#crop');
        return;
      }
      if (btn.dataset['steps'] === 'T10,T09') {
        navigate('#text');
        return;
      }
      const steps = btn.dataset['steps']!.split(',').map(
        (id) => one('.card[data-id="' + id + '"]').dataset['name']!,
      );
      info(
        'Planned workflow',
        btn.textContent.trim(),
        'These steps will work together once the tools are available.',
        steps,
        btn.dataset['steps']!.includes('T11'),
      );
    }),
);
const ageDesk = attachAge();
const differenceDesk = attachDifference();
const jsonDesk = attachJson();
const percentDesk = attachPercentage();
const unitDesk = attachUnits();
const editor = attachTextDesk();
function sendText(text: string) {
  if (editor.hasWork() && !window.confirm('Replace the current text and its undo history?')) return;
  editor.load(text);
  navigate('#text');
}
function openWord(file: File) {
  navigate('#word-pdf');
  wordPdf.add(file);
}
const files = attachWorkspace(navigate, sendText, openWord);
const pdfDesk = attachPdfDesk(navigate, sendText);
const protectDesk = attachProtect();
let cleaner: ReturnType<typeof import('./pdf-cleaner').attachCleaner> | undefined;
async function openCleaner(file?: File) {
  const epoch = sessionId;
  try {
    const { attachCleaner } = await import('./pdf-cleaner');
    if (epoch !== sessionId || one('#pdf-cleaner').hidden) return;
    cleaner ??= attachCleaner();
    if (file) void cleaner.add(file);
  } catch {
    one('#clean-status').textContent = 'Cleaner unavailable. Reload the page and try again.';
  }
}
const formDesk = attachForm((file) => {
  if (pdfDesk.hasFiles()) {
    if (!confirm('Replace the PDF list and its unsaved edits with this document?')) return;
    pdfDesk.reset();
  }
  navigate('#annotate');
  void pdfDesk.add([file]);
});
const wordPdf = attachWordPdf((file) => {
  if (pdfDesk.hasFiles() && !confirm('Add the converted PDF to your current PDF list?')) return;
  navigate('#organize');
  void pdfDesk.add([file]);
});
one('#workspace-protect').onclick = () => {
  const file = files.pdf();
  if (file) {
    navigate('#protect-pdf');
    void protectDesk.add(file);
  }
};
one('#workspace-form').onclick = () => {
  const file = files.pdf();
  if (file) {
    navigate('#pdf-form');
    void formDesk.add(file);
  }
};
one('#workspace-pdf').onclick = () => {
  const file = files.pdf();
  if (!file) return;
  if (
    pdfDesk.hasFiles() &&
    !window.confirm('Add this PDF to the files already in the PDF workspace?')
  )
    return;
  navigate('#organize');
  void pdfDesk.add([file]);
};
const photoPdf = attachPhotoPdf((file) => {
  navigate('#organize');
  void pdfDesk.add([file]);
});
one('#send-pdf').onclick = () => {
  const file = files.result();
  if (file) {
    navigate('#images-pdf');
    void photoPdf.add([file]);
  }
};
let sessionId = 0;
const hero = one('#home-open');
const tip = one('#drop-tip');
hero.ondragover = (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  hero.classList.add('dragging');
};
hero.ondragleave = (event) => {
  if (!(event.relatedTarget instanceof Node && hero.contains(event.relatedTarget)))
    hero.classList.remove('dragging');
};
hero.ondrop = (event) => {
  event.preventDefault();
  hero.classList.remove('dragging');
  tip.hidden = true;
  const items = Array.from(event.dataTransfer?.files ?? []);
  if (!items.length) return;
  if (items.length === 1) {
    if (/\.docx?$/i.test(items[0]!.name)) openWord(items[0]!);
    else files.openFile(items[0]!);
    return;
  }
  if (items.every((file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) {
    if (pdfDesk.hasFiles() && !confirm('Add the dropped PDFs to your current list?')) return;
    navigate('#merge');
    void pdfDesk.add(items);
  } else if (items.every((file) => file.type.startsWith('image/'))) {
    navigate('#images-pdf');
    void photoPdf.add(items);
  } else {
    tip.hidden = false;
    tip.textContent = 'Drop one file, a set of PDFs or a set of images.';
  }
};
const results = attachResults(
  (file, view) => {
    if (shared) return;
    if (view === '#pdf-cleaner') {
      navigate(view);
      void openCleaner(file);
      return;
    }
    if (view === '#protect-pdf') {
      navigate(view);
      void protectDesk.add(file);
      return;
    }
    if (view === '#pdf-form') {
      navigate(view);
      void formDesk.add(file);
      return;
    }
    if (view === '#word-pdf') {
      openWord(file);
      return;
    }
    if (view === '#images-pdf') {
      navigate(view);
      void photoPdf.add([file]);
      return;
    }
    if (file.type === 'application/pdf') {
      if (pdfDesk.hasFiles()) {
        if (view === '#merge') {
          if (!confirm('Add this PDF to the current list?')) return;
        } else {
          if (!confirm('Replace the PDF list and its unsaved changes with this result?')) return;
          pdfDesk.reset();
        }
      }
      navigate(view);
      void pdfDesk.add([file]);
      return;
    }
    if (view === '#text') {
      const epoch = sessionId;
      void file.text().then((text) => {
        if (epoch === sessionId && currentView() === '#workspace') sendText(text);
      });
      return;
    }
    files.replace(file, view);
  },
  () => {
    recent.length = 0;
    one('#recent-links').replaceChildren();
  },
);
function resetSession(enabled: boolean) {
  sessionId++;
  tip.hidden = true;
  results.reset();
  entries.clear();
  flow = [];
  recent.length = 0;
  one('#flow-title').textContent = '';
  one('#flow-steps').replaceChildren();
  ageDesk.reset();
  differenceDesk.reset();
  jsonDesk.reset();
  percentDesk.reset();
  unitDesk.reset();
  pdfDesk.reset();
  photoPdf.reset();
  wordPdf.reset();
  formDesk.reset();
  protectDesk.reset();
  cleaner?.reset();
  shared = enabled;
  files.setWorkflow(false);
  files.reset();
  editor.reset();
  dialog.close();
  quick.close();
  search.value = '';
  favorites.clear();
  if (!enabled) for (const id of storedIds(read('s247.favorites'), favoriteIds)) favorites.add(id);
  remembered = !enabled;
  const dark = !shared && read('s247.theme') === 'dark';
  document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
  pressed(theme, dark);
  one('#cards').classList.remove('list');
  all('[data-view]').forEach((btn) => pressed(btn, btn.dataset['view'] === 'grid'));
  showFlows(false);
}
function clearSession(enabled: boolean) {
  resetSession(enabled);
  history.replaceState({ shared }, '', '/');
  changePage('/');
  one('.brand').focus({ preventScroll: true });
}
attachShared(clearSession);
window.addEventListener('pagehide', () => {
  sessionId++;
  entries.clear();
  editor.reset();
  search.value = '';
  if (shared) {
    favorites.clear();
    render();
  }
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  resetSession(sharedMode());
  restorePage(true);
});
restorePage(true);
