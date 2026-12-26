import { strToU8, zipSync } from 'fflate';

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = 'http://schemas.openxmlformats.org/';
const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Input becomes text nodes only. No embedded files, links or fields.
function escapeText(text: string) {
  return text
    .replace(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function paragraphs(text: string, keepLines: boolean) {
  const out: string[] = [];
  let parts: string[] = [];
  const flush = () => {
    if (parts.length) out.push(parts.join(' '));
    parts = [];
  };
  for (const line of text.split(/\r\n?|\n/)) {
    const current = line.trim();
    if (!current) {
      flush();
      continue;
    }
    if (keepLines || /^(?:[•▪–*-]|\d{1,6}[.)])\s/u.test(current)) flush();
    parts.push(current);
    if (/[.!?:।॥]["'”’)]?$/u.test(current) || current.length < 28) flush();
  }
  flush();
  return out.length ? out : [''];
}

export function wordDocument(pages: string[], keepLines: boolean, pageBreaks: boolean) {
  if (!pages.some((page) => page.trim()))
    throw new Error('Choose a scan language under Text source. No selectable text found.');
  const limit = 'Select fewer pages. Too much text for one document.';
  if (pages.reduce((sum, page) => sum + page.length, 0) > 3000000) throw new Error(limit);
  const body: string[] = [];
  for (const [i, page] of pages.entries()) {
    const lines = paragraphs(page, keepLines);
    const numeric = (line: string) =>
      line.length < 150 ? line.match(/^(.+?)\s+([+-]?\d+[.,]\d+)\s+([+-]?\d+[.,]\d+)$/u) : null;
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j]!;
      if (body.length >= 50000) throw new Error(limit);
      const nextPage = i > 0 && j === 0 && pageBreaks;
      // Require consecutive decimal columns to avoid changing ordinary prose.
      if (numeric(line) && numeric(lines[j + 1] ?? '')) {
        if (nextPage) body.push('<w:p><w:pPr><w:pageBreakBefore/></w:pPr></w:p>');
        const rows: string[] = [];
        for (; j < lines.length; j++) {
          const row = numeric(lines[j]!);
          if (!row) break;
          if (rows.length >= 5000) throw new Error(limit);
          rows.push(
            '<w:tr>' +
              row
                .slice(1)
                .map(
                  (cell) =>
                    '<w:tc><w:p><w:r><w:t>' + escapeText(cell) + '</w:t></w:r></w:p></w:tc>',
                )
                .join('') +
              '</w:tr>',
          );
        }
        body.push(
          '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid><w:gridCol w:w="4800"/><w:gridCol w:w="2400"/><w:gridCol w:w="2400"/></w:tblGrid>' +
            rows.join('') +
            '</w:tbl>',
        );
        j--;
        continue;
      }
      body.push(
        '<w:p><w:pPr>' +
          (nextPage ? '<w:pageBreakBefore/>' : '') +
          '<w:spacing w:after="' +
          (keepLines ? 0 : 120) +
          '"/></w:pPr><w:r>' +
          '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Nirmala UI"/>' +
          '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:bidi="hi-IN"/></w:rPr>' +
          '<w:t xml:space="preserve">' +
          escapeText(line) +
          '</w:t></w:r></w:p>',
      );
    }
  }
  const zip = zipSync(
    {
      '[Content_Types].xml': strToU8(
        xml +
          '<Types xmlns="' +
          ns +
          'package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="' +
          mime +
          '.main+xml"/></Types>',
      ),
      '_rels/.rels': strToU8(
        xml +
          '<Relationships xmlns="' +
          ns +
          'package/2006/relationships">' +
          '<Relationship Id="rId1" Type="' +
          ns +
          'officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      ),
      'word/document.xml': strToU8(
        xml +
          '<w:document xmlns:w="' +
          ns +
          'wordprocessingml/2006/main"><w:body>' +
          body.join('') +
          '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
          '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>' +
          '</w:sectPr></w:body></w:document>',
      ),
    },
    { level: 3 },
  );
  return new Blob([new Uint8Array(zip)], { type: mime });
}
