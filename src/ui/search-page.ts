import { categoryFor } from '../content/categories';
import { toolHelp } from '../content/tool-help';
import { choices, routeFor } from '../content/choices';
import { base, byId, guides, pageFor, schema, viewFor } from '../content/search';
const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
export function address(view: string) {
  const page = pageFor(view);
  return page.path === '/' && view.startsWith('#') ? '/' + view : page.path;
}
export function currentView() {
  const hash = location.hash;
  if (
    hash === '#tools' ||
    ['#favorites', '#workspace', '#workflows'].includes(hash) ||
    guides.some((g) => g.view === hash)
  )
    return hash;
  return viewFor(location.pathname);
}
export function updatePage(view: string) {
  const page = pageFor(view);
  const guide = guides.find((g) => g.view === view);
  const url = base + page.path;
  document.title = page.title + ' | Sarkari247';
  get('link[rel="canonical"]').setAttribute('href', url);
  get('meta[property="og:url"]').setAttribute('content', url);
  for (const el of document.querySelectorAll(
    'meta[property="og:title"], meta[name="twitter:title"]',
  ))
    el.setAttribute('content', document.title);
  for (const el of document.querySelectorAll(
    'meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]',
  ))
    el.setAttribute('content', page.description);
  get('script[type="application/ld+json"]').textContent = JSON.stringify(schema(page));
  const directory = view === '#tools';
  for (const selector of ['#home-title', '#home-subtitle', '#site-summary'])
    get(selector).hidden = directory;
  for (const selector of ['#directory-title', '#directory-subtitle', '#directory-summary'])
    get(selector).hidden = !directory;
  for (const el of document.querySelectorAll<HTMLElement>('.page-title')) {
    const tag = el.closest('[hidden]') ? 'h2' : 'h1';
    if (el.localName === tag) continue;
    const next = document.createElement(tag);
    for (const attribute of el.attributes) next.setAttribute(attribute.name, attribute.value);
    next.append(...el.childNodes);
    el.replaceWith(next);
  }
  get('#guide').hidden = !guide;
  if (!guide) return;
  if (view === '#text' || view === '#count') {
    get('#text-title').textContent = guide.name;
    const counting = view === '#count';
    get('#count').classList.toggle('primary', counting);
    get('#clean').classList.toggle('primary', !counting);
    get('#text .edit-actions').prepend(get(counting ? '#count' : '#clean'));
  }
  const group = categoryFor(guide.id);
  get('#guide-category').textContent = group.name;
  get('#guide-category').setAttribute('href', group.path);
  const [question, answer] = toolHelp[guide.id]!;
  get('#guide-question').textContent = question;
  get('#guide-answer').textContent = answer;
  get('#guide-name').textContent = guide.name;
  get('#guide-summary').textContent = guide.description;
  const [input, output] = choices[guide.id]!;
  get('#guide-input').textContent = input;
  get('#guide-output').textContent = output;
  const route = routeFor(guide.id);
  get('#guide-route').textContent = route.name;
  get('#guide-route').setAttribute('href', route.path);
  get('#guide-heading').textContent = 'How to use ' + guide.name;
  get('#guide-example').textContent = guide.example;
  get('#guide-limit').textContent = guide.limit;
  get('#guide ol').replaceChildren(
    ...guide.steps.map((step) => {
      const li = document.createElement('li');
      li.textContent = step;
      return li;
    }),
  );
  get('#guide .related').replaceChildren(
    ...guide.related.map((id) => {
      const related = byId(id);
      const link = document.createElement('a');
      link.href = related.path;
      link.textContent = related.name;
      return link;
    }),
  );
}
