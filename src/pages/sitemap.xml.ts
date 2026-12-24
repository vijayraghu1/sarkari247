import { categories } from '../content/categories';
import { base, home, directory, guides, studio } from '../content/search';
import { infoPages } from '../content/info';
import { paths } from '../content/choices';
export function GET() {
  const urls = [home, directory, studio, ...categories, ...guides, ...infoPages, ...paths]
    .map((p) => '<url><loc>' + base + p.path + '</loc></url>')
    .join('');
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      urls +
      '</urlset>',
    { headers: { 'Content-Type': 'application/xml' } },
  );
}
