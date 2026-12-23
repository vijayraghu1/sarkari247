import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFString,
  PDFHexString,
  PDFRef,
} from 'pdf-lib';
import { unzlibSync } from 'fflate';

const limit = 4_000_000;
const error =
  'This PDF needs an XFA reader. Only unsigned UTF-8 forms with local datasets and supported field formulas can be edited.';

// Keep XFA isolated from the static parser. Detach before pdf-lib's getForm,
// which would otherwise permanently discard XFA. No XML instructions are evaluated.
export function detachXfa(doc: PDFDocument, acro: PDFDict) {
  const key = PDFName.of('XFA'),
    original = acro.get(key)!;
  const value = acro.lookup(key);
  const array = value instanceof PDFArray ? value : undefined;
  if (array && (!array.size() || array.size() % 2 || array.size() > 100)) throw new Error(error);
  let bytes = 0,
    packet = -1,
    xml = '',
    template = '';
  const refs = new Set<string>();
  for (let i = 0; i < (array?.size() ?? 1); i += 2) {
    const label = array?.lookup(i);
    if (array && !(label instanceof PDFString || label instanceof PDFHexString))
      throw new Error(error);
    const name =
      label instanceof PDFString || label instanceof PDFHexString ? label.decodeText() : 'xdp';
    const ref = array ? array.get(i + 1) : original;
    if (!(ref instanceof PDFRef) || refs.has(ref.toString())) throw new Error(error);
    refs.add(ref.toString());
    const raw = doc.context.lookup(ref);
    if (!(raw instanceof PDFRawStream)) throw new Error(error);
    const filter = raw.dict.lookup(PDFName.of('Filter'));
    let data: Uint8Array = raw.getContents();
    if (filter) {
      if (filter !== PDFName.of('FlateDecode') || raw.dict.has(PDFName.of('DecodeParms')))
        throw new Error(error);
      data = unzlibSync(data, { out: new Uint8Array(limit - bytes + 1) });
    }
    if ((bytes += data.length) > limit) throw new Error(error);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    if (
      (/<(?:[^<>:\s]+:)?script\b/i.test(text) && array && name !== 'template') ||
      /[\0]|<!\s*(?:doctype|entity)|<\?xml-stylesheet|<(?:[^<>:\s]+:)?(?:submit|signature|execute|connectionSet|connect|externalData|signData|wsdlConnection|uri)\b|(?:href|src)\s*=\s*['"](?:https?:|file:|\/\/)/i.test(
        text,
      )
    )
      throw new Error(error);
    if (name === 'template') {
      if (template) throw new Error(error);
      template = text;
    }
    if (name === 'datasets' || !array) {
      if (packet !== -1) throw new Error(error);
      packet = i;
      xml = text;
    }
  }
  if (packet === -1 && array && template) {
    xml =
      '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data/></xfa:datasets>';
  }
  if (!xml.trim()) throw new Error(error);
  acro.delete(key);
  return {
    xml,
    template,
    restore(updated: string) {
      const data = new TextEncoder().encode(updated);
      if (!data.length || data.length > limit) throw new Error(error);
      if (array && packet === -1) {
        const last = array.lookup(array.size() - 2);
        const end =
          (last instanceof PDFString || last instanceof PDFHexString) &&
          last.decodeText() === 'postamble'
            ? array.size() - 2
            : array.size();
        array.insert(end, PDFString.of('datasets'));
        array.insert(end + 1, doc.context.register(doc.context.flateStream(data)));
        acro.set(key, original);
        return;
      }
      const ref = array ? array.get(packet + 1) : original;
      if (!(ref instanceof PDFRef)) throw new Error(error);
      doc.context.assign(ref, doc.context.flateStream(data));
      acro.set(key, original);
    },
  };
}
