import { zipAvif, offerResult } from './results';
import { attachComparison } from './image-comparison';
import { imageBatch } from './image-batch';
import { sharedMode } from './shared';
import { printSize, density } from '../core/print-size';
import type { Intent } from '../core/tool-search';
import { requirementDesk } from './requirements';
import { pdfSignature, resizeSuggestion } from '../core/requirements';
import { byteLimit, fileSize } from './logic';
import { Session, fileArtifact } from '../core/session';
import { checkText, maxBytes } from '../core/text';
import { ToolError, problem } from '../core/errors';

import { inspectImage, oriented, proportional, type Options, type Encoded } from '../core/image';
import { runImage } from './image-job';
import { prepareImage } from './import-image';
import { imageAccept, inputFormat } from '../core/inputs';

export async function canPreview(file: File) {
  try {
    await inspectImage(file, file.name);
    return true;
  } catch {
    return false;
  }
}
function readText(file: File, signal: AbortSignal): Promise<string> {
  if (file.size > maxBytes) throw new ToolError('oversized');
  if (!/\.txt$/i.test(file.name) || (file.type && file.type !== 'text/plain'))
    throw new ToolError('unreadable');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const cancel = () => reader.abort();
    signal.addEventListener('abort', cancel, { once: true });
    reader.onloadend = () => signal.removeEventListener('abort', cancel);
    reader.onerror = reader.onabort = () => reject(new ToolError('unreadable'));
    reader.onload = () => {
      try {
        if (!(reader.result instanceof ArrayBuffer)) throw new ToolError('unreadable');
        const value = new TextDecoder('utf-8', { fatal: true }).decode(reader.result);
        checkText(value);
        resolve(value);
      } catch (error) {
        reject(error instanceof ToolError ? error : new ToolError('unreadable'));
      }
    };
    reader.readAsArrayBuffer(file);
  });
}
export function attachWorkspace(
  open: (path: string) => void,
  transfer: (value: string) => void,
  openWord: (file: File) => void,
) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const filePicker = get<HTMLInputElement>('picker'),
    limit = get<HTMLInputElement>('limit'),
    unit = get<HTMLSelectElement>('unit');
  const photo = get<HTMLImageElement>('photo'),
    result = get('result'),
    clear = get<HTMLButtonElement>('clear'),
    drop = get('drop');
  const metadata = get('metadata');
  const comparison = attachComparison();
  const quickSizes = get('size-presets').querySelectorAll<HTMLButtonElement>('button');
  const demo = get<HTMLButtonElement>('image-sample');
  const quickDownload = get<HTMLButtonElement>('quick-download');
  const smaller = get<HTMLButtonElement>('fit-smaller');
  const exact = get<HTMLAnchorElement>('save-original');
  const session = new Session<ReturnType<typeof fileArtifact>>();
  const read = get<HTMLButtonElement>('read-text'),
    note = get('import-status');
  read.onclick = async () => {
    const ticket = revision;
    read.disabled = true;
    note.textContent = 'Reading text…';
    try {
      const value = await session.run((input, signal) => readText(input.value, signal));
      if (ticket !== revision) return;
      note.textContent = '';
      transfer(value);
    } catch (error) {
      if (ticket === revision) note.textContent = problem(error);
    } finally {
      if (ticket === revision) read.disabled = false;
    }
  };

  const output = get<HTMLImageElement>('compressed-photo'),
    download = get<HTMLAnchorElement>('image-download');
  const submit = get<HTMLButtonElement>('compress-button'),
    cancel = get<HTMLButtonElement>('cancel-image');
  const quality = get<HTMLInputElement>('quality'),
    codec = get<HTMLSelectElement>('image-format');
  const format = (bytes: number) =>
    bytes.toLocaleString('en-US') + ' ' + (bytes === 1 ? 'byte' : 'bytes');
  const convertFormat = get<HTMLSelectElement>('convert-format'),
    fill = get<HTMLInputElement>('convert-fill'),
    convertQuality = get<HTMLInputElement>('convert-quality');
  const checker = requirementDesk(check, inspect);
  const checkedDownload = get<HTMLAnchorElement>('checked-download');
  let detected = '',
    generated: File | undefined;
  let converting = false;
  let revision = 0,
    job = 0,
    busy = false,
    compressor = false,
    objectUrl = '',
    outputUrl = '',
    error = '';
  const automatic = get<HTMLInputElement>('finish-auto'),
    finishWidth = get<HTMLInputElement>('finish-width'),
    finishHeight = get<HTMLInputElement>('finish-height'),
    finishMax = get<HTMLInputElement>('finish-max'),
    finishFit = get<HTMLSelectElement>('finish-fit');
  let workflow = false;
  const finishing = () => workflow && cropping && automatic.checked;
  const finishCap = () => byteLimit(finishMax.valueAsNumber, 1000);
  for (const elem of [automatic, finishWidth, finishHeight, finishMax, finishFit])
    elem.oninput = invalidate;
  const cap = () => byteLimit(limit.valueAsNumber, Number(unit.value));
  const original = () => session.original?.value;
  let prepared: File | undefined;
  let crop: ReturnType<typeof import('./crop').cropEditor> | undefined;
  let loadingCrop = false;
  function loadCrop() {
    if (!prepared || loadingCrop || crop) return;
    loadingCrop = true;
    get('crop-hint').textContent = 'Opening the crop editor…';
    void import('./crop')
      .then(({ cropEditor }) => {
        crop = cropEditor(photo, invalidate);
        crop.reset();
        if (cropping) {
          compare(false);
          check();
        }
      })
      .catch(() => {
        loadingCrop = false;
        get('crop-hint').textContent = 'Crop editor unavailable. Reload the page to retry.';
      });
  }
  let route = '#workspace',
    cropping = false,
    restoreRoute = '#resize';
  let resizing = false,
    resized: File | undefined,
    previous: File | undefined;
  const width = get<HTMLInputElement>('resize-width'),
    height = get<HTMLInputElement>('resize-height'),
    lock = get<HTMLInputElement>('ratio');
  const measure = get<HTMLSelectElement>('measure'),
    dpi = get<HTMLInputElement>('print-dpi'),
    fit = get<HTMLSelectElement>('resize-fit'),
    minimum = get<HTMLInputElement>('resize-min'),
    maximum = get<HTMLInputElement>('resize-max');
  const resizeLimit = () => (maximum.value ? byteLimit(maximum.valueAsNumber, 1000) : 12000000);
  const targetSize = () => ({
    ...printSize(width.valueAsNumber, height.valueAsNumber, measure.value, dpi.valueAsNumber),
    fit: lock.checked ? 'stretch' : fit.value,
    dpi: dpi.valueAsNumber,
  });
  const lossless = () => ['image/png', 'image/tiff'].includes(convertFormat.value);
  const conversionOptions = (): Options => ({
    cap: 50_000_000,
    format:
      lossless() || convertFormat.value === 'image/avif'
        ? 'image/png'
        : convertFormat.value === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg',
    quality: convertQuality.valueAsNumber,
    conversionBackground: fill.value,
  });
  let formats: ReturnType<typeof import('./format-preview').attachFormats> | undefined;
  let loadingFormats = false;
  function updateFormats() {
    if (formats) formats(converting ? prepared : undefined, conversionOptions(), busy, !!outputUrl);
    else if (converting && !loadingFormats) {
      loadingFormats = true;
      void import('./format-preview')
        .then(({ attachFormats }) => {
          formats = attachFormats(get, runImage, fileSize, (format, encoded) => {
            convertFormat.value = format;
            void compress(false, encoded);
          });
          updateFormats();
        })
        .catch(() => {
          loadingFormats = false;
        });
    }
  }
  get<HTMLInputElement>('batch-picker').accept = imageAccept;
  const resetBatch = imageBatch(() => {
    if (converting) return { params: conversionOptions(), min: 0, output: convertFormat.value };
    const ceiling = resizing ? resizeLimit() : cap();
    if (!ceiling || (resizing && submit.disabled)) throw new ToolError('invalid');
    return {
      params: {
        format: codec.value === 'image/webp' ? 'image/webp' : 'image/jpeg',
        quality: quality.valueAsNumber,
        cap: ceiling,
      },
      target: resizing ? { ...targetSize(), fit: lock.checked ? 'contain' : fit.value } : undefined,
      min: resizing ? minimum.valueAsNumber * 1000 : 0,
    };
  });
  let refreshFrame: ReturnType<typeof import('./resize-preview').attachResizePreview> | undefined;
  let loadingFrame = false;
  function updateFrame() {
    if (refreshFrame) refreshFrame(resizing && !!prepared, !!outputUrl);
    else if (
      resizing &&
      (prepared || get<HTMLDetailsElement>('image-presets').open) &&
      !loadingFrame
    ) {
      loadingFrame = true;
      void import('./resize-preview')
        .then(({ attachResizePreview }) => {
          refreshFrame = attachResizePreview(get, scale, invalidate, targetSize, sharedMode);
          updateFrame();
        })
        .catch(() => {
          loadingFrame = false;
          get('resize-tip').textContent =
            'Frame preview unavailable. Resize with the pixel fields or reload to retry.';
        });
    }
  }
  get('image-presets').ontoggle = updateFrame;
  let readDpi: number | undefined;
  const toUnit = (v: number) =>
    String(
      Number(
        (
          v *
          (measure.value === 'px'
            ? 1
            : (measure.value === 'cm' ? 2.54 : measure.value === 'mm' ? 25.4 : 1) /
              dpi.valueAsNumber)
        ).toFixed(5),
      ),
    );
  let suggested: Intent['dimensions'];
  const scales = document.querySelectorAll<HTMLButtonElement>('[data-scale]');
  function scale(percent: number) {
    width.value = prepared ? toUnit(proportional(percent, 100, photo.naturalWidth)) : '';
    height.value = prepared ? toUnit(proportional(percent, 100, photo.naturalHeight)) : '';
  }
  function sync(byWidth: boolean) {
    if (prepared && lock.checked) {
      const value = (byWidth ? width : height).valueAsNumber;
      (byWidth ? height : width).value =
        value > 0
          ? measure.value !== 'px'
            ? String(
                Number(
                  (
                    value *
                    (byWidth
                      ? photo.naturalHeight / photo.naturalWidth
                      : photo.naturalWidth / photo.naturalHeight)
                  ).toFixed(5),
                ),
              )
            : String(
                byWidth
                  ? proportional(value, photo.naturalWidth, photo.naturalHeight)
                  : proportional(value, photo.naturalHeight, photo.naturalWidth),
              )
          : '';
    }
    invalidate();
  }
  dpi.oninput = fit.onchange = minimum.oninput = maximum.oninput = invalidate;
  width.oninput = lock.onchange = () => sync(true);
  height.oninput = () => sync(false);
  for (const button of scales)
    button.onclick = () => {
      lock.checked = true;
      scale(Number(button.dataset['scale']));
      invalidate();
    };
  function message(text: string, bad = false) {
    result.dataset['error'] = String(bad);
    result.textContent = text;
    get('frame-error').textContent = resizing && bad ? text : '';
    get('frame-error').hidden = !resizing || !bad;
  }
  function check() {
    const max = cap(),
      file = original();
    get('limit-note').textContent =
      max === null ? 'Enter a limit from 0.001 to 1,000,000.' : format(max) + ' maximum';
    for (const option of quickSizes)
      option.setAttribute('aria-pressed', String(max === Number(option.dataset['cap']) * 1000));
    get('quality-label').textContent = quality.value + '%';
    get('settings-summary').textContent =
      (codec.value === 'image/jpeg' ? 'JPEG' : 'WebP') + ' · ≤ ' + quality.value + '%';
    get('background-note').hidden = converting || codec.value !== 'image/jpeg';
    const keep =
      route === '#compress' &&
      !busy &&
      prepared &&
      prepared.type === codec.value &&
      max !== null &&
      prepared.size <= max;
    get('original-fit').hidden = !keep;
    if (keep && prepared && file) {
      exact.href = objectUrl;
      exact.download = codec.value === 'image/jpeg' ? 'original.jpg' : 'original.webp';
      get('fit-note').textContent =
        (prepared.size === file.size
          ? 'This file already fits.'
          : 'Fits after removing trailing data.') + ' Save with the original quality and metadata.';
    } else exact.removeAttribute('href');
    if (route === '#compress') submit.textContent = keep ? 'Compress anyway' : 'Compress image';
    get('fill-label').hidden = convertFormat.value !== 'image/jpeg';
    get('convert-lossy').hidden = lossless() || convertFormat.value === 'image/avif';
    get('convert-value').textContent = convertQuality.value + '%';
    updateFormats();
    get('convert-note').textContent =
      convertFormat.value === 'image/jpeg'
        ? 'Transparent areas will use the selected background.'
        : lossless()
          ? 'Lossless output keeps transparency. File size may increase.'
          : convertFormat.value === 'image/avif'
            ? 'AVIF uses 85% quality. First use loads a local encoder.'
            : 'Keeps transparency where WebP encoding is supported.';
    get('send-convert').hidden = converting || !resized;
    submit.hidden = busy || !!outputUrl || !smaller.hidden;
    cancel.hidden = !busy;
    submit.disabled =
      !file || !prepared || (!resizing && !cropping && !converting && max === null) || busy;
    get('image-presets').hidden = sharedMode();
    get('batch').hidden = !converting && route !== '#compress' && (!resizing || !prepared);
    get('batch-help').textContent = converting
      ? 'Convert a separate set with these settings. Dimensions stay unchanged. Only one frame per image is saved.'
      : resizing
        ? 'Apply these dimensions and limits to new images. Locked proportions use padding.'
        : 'Apply this size limit and format to new images. Dimensions stay unchanged.';
    get('send-resized').hidden = !resized;
    get('send-crop').hidden = !cropping || !resized;
    if (cropping) {
      loadCrop();
      if (!crop?.check(!!prepared)) submit.disabled = true;
      get('crop-go').hidden = finishing() || busy || submit.disabled;
    }
    get('finish-photo').hidden = !cropping || !workflow;
    get('finish-fields').hidden = !automatic.checked;
    if (cropping)
      submit.textContent = finishing() ? 'Prepare & check image' : 'Apply crop & rotation';
    if (finishing()) {
      const valid =
        [finishWidth, finishHeight, finishMax].every(
          (field) => field.value && field.validity.valid,
        ) &&
        finishCap() !== null &&
        finishWidth.valueAsNumber * finishHeight.valueAsNumber <= 12000000;
      if (!valid) submit.disabled = true;
      get('finish-hint').textContent = valid
        ? finishFit.value === 'contain'
          ? 'Keeps the full selection with padding.'
          : 'Trims the selection from the centre.'
        : 'Enter whole pixels up to 8,192 per side, 12 megapixels total, and a limit up to 12,000 KB.';
      get('send-crop').hidden = get('send-resized').hidden = true;
    }
    get('undo-resize').hidden = !previous;
    if (resizing) {
      width.disabled = height.disabled = lock.disabled = !prepared;
      for (const button of scales) button.disabled = !prepared;
      get('fit-label').hidden = lock.checked;
      let tip = lock.checked
        ? 'The other side rounds to the nearest pixel.'
        : fit.value === 'stretch'
          ? 'Changing proportions can stretch your image.'
          : '';
      if (prepared) {
        try {
          const size = targetSize();
          tip =
            size.width +
            ' × ' +
            size.height +
            ' px · ' +
            (codec.value === 'image/jpeg'
              ? 'JPEG embeds print DPI. '
              : 'DPI used for conversion only. ') +
            tip;
          if (
            !dpi.value ||
            !dpi.validity.valid ||
            !minimum.validity.valid ||
            !maximum.validity.valid ||
            resizeLimit() === null ||
            minimum.valueAsNumber > (maximum.valueAsNumber || 12000)
          ) {
            submit.disabled = true;
            tip = 'Use 1–1,200 DPI and a valid size range up to 12,000 KB.';
          }
          if (size.width > photo.naturalWidth || size.height > photo.naturalHeight)
            tip += ' Enlarging may soften details.';
        } catch {
          submit.disabled = true;
          tip = 'Choose a size within 1–8,192 pixels per side and 12 megapixels.';
        }
      }
      get('resize-tip').textContent = tip;
    }
    get('compress-link').hidden = compressor || !prepared;
    get('workspace-protect').hidden =
      get('workspace-form').hidden =
      get('workspace-pdf').hidden =
        !file || detected !== 'PDF';
    get('send-pdf').hidden = get('send-check').hidden = !generated;
    const checking = route === '#check';
    get('check-preset').hidden = !checking || !previous;
    get('check-fixes').hidden = !checking || !prepared;
    checkedDownload.hidden = !checking || !previous || !prepared;
    if (checkedDownload.hasAttribute('href')) {
      URL.revokeObjectURL(checkedDownload.href);
      checkedDownload.removeAttribute('href');
    }
    if (!checkedDownload.hidden && file) {
      checkedDownload.href = URL.createObjectURL(file);
      checkedDownload.download = file.name;
    }
    get('compare').hidden = download.hidden = !compressor || !outputUrl;
    quickDownload.hidden = download.hidden;
    updateFrame();
    get('webp-help').hidden = download.hidden || !download.download.endsWith('.webp');
    if (checking) {
      if (file && !detected && !error) {
        checker.render();
        message('Checking file on this device…');
        return;
      }
      const report = checker.render(
        file
          ? {
              dpi: readDpi,
              bytes: file.size,
              format: detected,
              width: prepared ? photo.naturalWidth : 0,
              height: prepared ? photo.naturalHeight : 0,
            }
          : undefined,
        file,
      );
      message(report.text, report.bad);
      return;
    }
    if (compressor) {
      if (!outputUrl && !busy && smaller.hidden) message(error, !!error);
      return;
    }
    if (!file || max === null) {
      message('');
      return;
    }
    const size = file.size;
    message(
      size > max
        ? format(size - max) + ' over the limit'
        : size === max
          ? 'Exactly at the limit'
          : format(max - size) + ' under the limit',
      size > max,
    );
  }
  function compare(show: boolean, split = false) {
    const after = show && !!outputUrl;
    const compatible =
      !!outputUrl &&
      !!prepared &&
      (route === '#compress' || converting || (resizing && !!refreshFrame));
    const sideBySide = compatible && after && split;
    get('show-split').hidden = !compatible;
    get('show-split').setAttribute('aria-pressed', String(sideBySide));
    photo.hidden = !prepared || (after && !sideBySide) || (cropping && !!crop);
    crop?.show(cropping && !!prepared && !after);
    const reduced =
      route === '#compress' &&
      after &&
      (photo.naturalWidth !== output.naturalWidth || photo.naturalHeight !== output.naturalHeight);
    const edited = resizing || cropping || reduced;
    output.hidden = !after;
    get('dimensions').hidden = after && edited;
    get('result-dimensions').hidden = !after || !edited;
    get('result-dimensions').textContent =
      after && edited
        ? (reduced ? photo.naturalWidth + ' × ' + photo.naturalHeight + ' → ' : '') +
          output.naturalWidth +
          ' × ' +
          output.naturalHeight +
          ' px'
        : '';
    get('show-original').setAttribute('aria-pressed', String(!after));
    get('show-output').setAttribute('aria-pressed', String(after && !sideBySide));
    comparison(sideBySide, photo);
  }
  get('show-split').onclick = () => compare(true, true);
  get('show-original').onclick = () => compare(false);
  get('show-output').onclick = () => compare(true);
  function invalidate() {
    smaller.hidden = true;
    resetBatch();
    resized = undefined;
    generated = undefined;
    job++;
    if (busy) session.cancel();
    busy = false;
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = '';
    output.removeAttribute('src');
    offerResult(download);
    if (download.hasAttribute('href')) URL.revokeObjectURL(download.href);
    download.removeAttribute('href');
    get('output-size').textContent = '';
    compare(false);
    check();
  }
  function release() {
    prepared = undefined;
    readDpi = undefined;
    detected = '';
    checker.render();
    previous = undefined;
    lock.checked = true;
    scale(100);
    revision++;
    session.reset();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    photo.removeAttribute('src');
    crop?.reset();
    error = '';
    get('dimensions').textContent = '';
    invalidate();
  }
  function mode(path: string) {
    const checking = path === '#check';
    const image = path !== '#workspace' && !checking,
      resize = path === '#resize';
    const switched = route !== path;
    if (route === '#check' && prepared && switched) {
      const r = checker.rules();
      if (path === '#compress' && byteLimit(Number(r.maximum), r.unit) !== null) {
        limit.value = r.maximum;
        unit.value = String(r.unit);
      }
      if (path === '#convert' && ['JPEG', 'PNG', 'WEBP'].includes(r.format))
        convertFormat.value = 'image/' + r.format.toLowerCase();
      if (path === '#resize') {
        measure.value = 'px';
        width.step = height.step = '1';
        width.min = height.min = '1';
        scale(100);
        if (r.dpi) dpi.value = r.dpi;
        maximum.value = r.maximum ? String((Number(r.maximum) * r.unit) / 1000) : '';
        minimum.value = r.minimum ? String((Number(r.minimum) * r.unit) / 1000) : '';
      }
      if (['JPEG', 'WEBP'].includes(r.format)) codec.value = 'image/' + r.format.toLowerCase();
      if (path === '#resize' && (r.width || r.height || r.maxWidth || r.maxHeight)) {
        const target = resizeSuggestion(photo.naturalWidth, photo.naturalHeight, r);
        if (target) {
          lock.checked = false;
          fit.value = 'contain';
          width.value = String(target.width);
          height.value = String(target.height);
        }
      }
    }
    route = path;
    get('size-presets').hidden = route !== '#compress';
    demo.hidden =
      !checking && !resize && route !== '#compress' && route !== '#crop' && route !== '#convert';
    filePicker.multiple = checking;
    if (checking) void checker.load();
    else if (switched) checker.stop();
    get('check-settings').hidden = get('check-notice').hidden = !checking;
    cropping = path === '#crop';
    converting = path === '#convert';
    get('convert-settings').hidden = !converting;
    get('encoding').hidden = converting;
    drop.classList.toggle('converting', converting);
    get('crop-settings').hidden = !cropping;
    if (switched) invalidate();
    compressor = image;
    resizing = resize;
    get('resize-settings').hidden = !resize;
    get('size-settings').hidden = resize || cropping || converting || checking;
    get('quality-tip').textContent =
      resize || cropping
        ? 'Quality may decrease to fit the size limit.'
        : 'Quality may decrease to fit. Resizing is optional.';
    submit.textContent = converting
      ? 'Convert image'
      : cropping
        ? 'Apply crop & rotation'
        : resize
          ? 'Resize image'
          : 'Compress image';
    output.alt = converting
      ? 'Converted image'
      : cropping
        ? 'Cropped image'
        : resize
          ? 'Resized image'
          : 'Compressed image';
    get('workspace-heading').textContent = checking
      ? 'Document Requirement Checker'
      : converting
        ? 'Image Format Converter'
        : cropping
          ? 'Image Cropper & Rotator'
          : resize
            ? 'Image Resizer'
            : image
              ? 'Image Compressor'
              : 'Your workspace';
    get('compress-settings').hidden = get('image-notice').hidden = !image;
    get('file-notice').hidden = image || checking;
    get('prompt-text').textContent = checking
      ? 'Drop images or PDFs here. Check up to 12 files together.'
      : image
        ? 'Drop an image here, including HEIC, GIF or TIFF.'
        : 'Drop a file here or choose one to check its size.';
    get('missing-image').textContent = image
      ? 'No preview available'
      : 'Size only · No image preview';
    get('try-other').hidden = !image;
    read.hidden = checking || image || !original()?.name.toLowerCase().endsWith('.txt');
    filePicker.accept = image ? imageAccept : '';
    check();
  }
  function paint() {
    const file = original(),
      name = file?.name ?? '';
    note.textContent = '';
    read.disabled = false;
    get('filename').textContent = name;
    metadata.querySelector('bdi')!.textContent = name;
    get('source').querySelector('strong')!.textContent = file ? fileSize(file.size) : '';
    clear.disabled = !file;
    get('source').hidden = get('selection').hidden = metadata.hidden = !file;
    get('prompt').hidden = !!file;
    get('add-label').textContent = file ? 'Replace file' : 'Add file';
    mode(route);
  }
  async function inspect(file: File, restore?: File, destination?: string) {
    get('dimensions').replaceChildren();
    const home = get('workspace').hidden;
    const next =
      destination ?? (home ? (inputFormat(file.name) ? '#compress' : '#workspace') : route);
    if (restore && !previous) restoreRoute = route;
    release();
    previous = restore;
    session.start(fileArtifact(file));
    const version = revision;
    paint();
    open(next);
    try {
      if (await pdfSignature(file)) {
        if (version !== revision) return;
        detected = 'PDF';
        error = 'Choose an image to use this tool.';
        check();
        return;
      }
      if (version !== revision) return;
      const source = await session.run((input, signal) =>
        prepareImage(input.value, signal, () => {
          if (version === revision)
            get('dimensions').textContent = 'Loading the local image decoder…';
        }),
      );
      const header = source.header;
      if (version !== revision) return;
      const url = URL.createObjectURL(source.file);
      objectUrl = url;
      photo.src = url;
      await photo.decode().catch(() => {
        throw new ToolError('decode');
      });
      if (version !== revision) return;
      if (!oriented(header, photo.naturalWidth, photo.naturalHeight)) throw new ToolError('image');
      const resolution = await density(file);
      if (version !== revision) return;
      readDpi = resolution;
      prepared = source.file;
      detected = source.kind;
      crop?.reset();
      scale(100);
      if (suggested && route === '#resize') {
        lock.checked = false;
        width.value = String(suggested.width);
        height.value = String(suggested.height);
      }
      suggested = undefined;
      get('dimensions').textContent =
        photo.naturalWidth +
        ' × ' +
        photo.naturalHeight +
        ' px' +
        (source.still ? ' · Only the displayed still image will be saved.' : '');
      compare(false);
      metadata.hidden = true;
      check();
    } catch (reason) {
      if (version !== revision) return;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = '';
      photo.removeAttribute('src');
      photo.hidden = true;
      get('dimensions').textContent = '';
      error = reason instanceof ToolError ? problem(reason) : problem(new ToolError('image'));
      if (reason instanceof ToolError && reason.code === 'timeout') {
        error = 'Image decoder timed out. Check your connection for the first download.';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Retry decoding';
        retry.onclick = () => void inspect(file, restore, destination);
        get('dimensions').replaceChildren(retry);
      }
      check();
    }
  }
  async function compress(reduce = false, encoded?: Encoded) {
    if (reduce && (route !== '#compress' || smaller.hidden)) return;
    const file = original(),
      max = finishing()
        ? finishCap()
        : converting
          ? 50_000_000
          : resizing
            ? resizeLimit()
            : cropping
              ? 12_000_000
              : cap();
    const source = prepared;
    if (!file || !source || !objectUrl || busy || max === null) return;
    invalidate();
    const ticket = job;
    busy = true;
    check();
    message(
      converting
        ? 'Converting and checking the result…'
        : cropping
          ? 'Cropping and checking the result…'
          : resizing || reduce
            ? 'Resizing and checking the result…'
            : 'Compressing and checking the result…',
    );
    const params: Options = converting
      ? conversionOptions()
      : {
          cap: max,
          format: codec.value === 'image/jpeg' ? 'image/jpeg' : 'image/webp',
          quality: quality.valueAsNumber,
        };
    try {
      const target = finishing()
        ? {
            selection: crop!.read(),
            width: finishWidth.valueAsNumber,
            height: finishHeight.valueAsNumber,
            fit: finishFit.value,
          }
        : cropping
          ? crop!.read()
          : resizing
            ? targetSize()
            : undefined;
      const out =
        encoded ??
        (await session.run((_, signal) =>
          runImage(source, params, signal, reduce ? 'smaller' : target),
        ));
      if (ticket !== job) return;
      const tif = converting && convertFormat.value === 'image/tiff';
      const avif = converting && convertFormat.value === 'image/avif';
      if (avif) {
        message('Encoding AVIF…');
        const { decode } = await import('./import-image');
        if (ticket !== job) return;
        out.blob = await session.run((_, signal) =>
          decode(new File([out.blob], 'input.png'), signal, true),
        );
        if (ticket !== job) return;
      }
      const ext = avif
        ? 'avif'
        : tif
          ? 'tiff'
          : params.format === 'image/jpeg'
            ? 'jpg'
            : params.format === 'image/png'
              ? 'png'
              : 'webp';
      const name =
        (converting
          ? 'converted'
          : target
            ? (finishing() ? 'prepared-' : cropping ? 'cropped-' : 'resized-') +
              target.width +
              'x' +
              target.height
            : 'compressed') +
        '.' +
        ext;
      const header = avif
        ? { width: out.width, height: out.height }
        : await inspectImage(out.blob, tif ? 'preview.png' : name, converting);
      if (ticket !== job) return;
      const w = photo.naturalWidth,
        h = photo.naturalHeight;
      const edge = Math.max(w, h),
        side = Math.max(header.width, header.height);
      if (reduce && side >= edge) throw new ToolError('failed');
      if (
        header.width !== (reduce ? proportional(w, edge, side) : (target?.width ?? w)) ||
        header.height !== (reduce ? proportional(h, edge, side) : (target?.height ?? h)) ||
        header.width !== out.width ||
        header.height !== out.height
      )
        throw new ToolError('failed');
      const url = URL.createObjectURL(out.blob);
      output.src = url;
      try {
        await output.decode();
      } catch {
        URL.revokeObjectURL(url);
        throw new ToolError('failed');
      }
      if (ticket !== job) {
        URL.revokeObjectURL(url);
        return;
      }
      if (output.naturalWidth !== header.width || output.naturalHeight !== header.height) {
        URL.revokeObjectURL(url);
        throw new ToolError('failed');
      }
      outputUrl = url;
      if (tif) {
        const { photoTiff } = await import('../core/pdf-render-raster');
        if (ticket !== job) return;
        out.blob = photoTiff(output);
        URL.revokeObjectURL(url);
        outputUrl = URL.createObjectURL(out.blob);
      }
      if (out.blob.size <= 12_000_000) {
        generated = new File([out.blob], name, { type: out.blob.type });
        if (target || converting) resized = generated;
      }
      const zip = avif && zipAvif;
      const payload = zip ? await (await import('./format-preview')).archive(out.blob) : out.blob;
      if (ticket !== job) return;
      download.href = zip ? URL.createObjectURL(payload) : outputUrl;
      download.download = zip ? 'converted.zip' : name;
      offerResult(download, payload);
      const label = zip ? 'AVIF ZIP' : ext.toUpperCase();
      download.textContent = 'Download ' + label;
      quickDownload.textContent = 'Save ' + label + ' · ' + fileSize(out.blob.size);
      get('output-size').textContent = ' → Result ' + fileSize(out.blob.size);
      const percent = Math.round((Math.abs(file.size - out.blob.size) / file.size) * 100);
      const delta =
        out.blob.size >= file.size
          ? 'No size saving. Your original already fits.'
          : percent + '% smaller.';
      busy = false;
      compare(true, route === '#compress');
      check();
      if (converting) {
        message(
          'Converted to ' +
            ext.toUpperCase() +
            ' · ' +
            header.width +
            ' × ' +
            header.height +
            ' px.' +
            (!resized ? ' Above the 12 MB limit for other tools.' : ''),
        );
        return;
      }
      if (finishing()) {
        message(
          'Checked · ' +
            header.width +
            ' × ' +
            header.height +
            ' px · ' +
            ext.toUpperCase() +
            ' · ' +
            fileSize(out.blob.size) +
            ' within ' +
            finishMax.value +
            ' KB. Review the image before downloading.',
        );
        return;
      }
      if (target) {
        message(
          (cropping ? 'Cropped to ' : 'Resized to ') +
            header.width +
            ' × ' +
            header.height +
            ' px · Quality ' +
            out.quality +
            '%.' +
            (resizing && out.blob.size < minimum.valueAsNumber * 1000
              ? ' Below minimum size. Increase dimensions or quality.'
              : ''),
          resizing && out.blob.size < minimum.valueAsNumber * 1000,
        );
        return;
      }
      if (reduce) {
        message(
          'Within limit · ' +
            fileSize(out.blob.size) +
            ' · ' +
            header.width +
            ' × ' +
            header.height +
            ' px. Zoom in to check small text before saving.',
        );
        return;
      }
      message(
        'Within limit · Dimensions unchanged · Quality ' +
          out.quality +
          '%. ' +
          delta +
          (out.quality < 35 ? ' Zoom in to check detail or raise the size limit.' : ''),
        out.blob.size >= file.size,
      );
    } catch (reason) {
      if (ticket !== job) return;
      busy = false;
      check();
      if (route === '#compress' && reason instanceof ToolError && reason.code === 'target') {
        if (!reduce && max >= 100 && Math.max(photo.naturalWidth, photo.naturalHeight) > 1) {
          smaller.textContent = 'Resize to fit ' + fileSize(max);
          smaller.hidden = false;
          submit.hidden = true;
          message(
            'Resize a copy without cropping, or raise the limit to keep all ' +
              photo.naturalWidth +
              ' × ' +
              photo.naturalHeight +
              ' pixels.',
          );
          smaller.focus({ preventScroll: true });
        } else
          message(
            'We couldn’t meet this limit. Increase the file size limit or try another format.',
            true,
          );
        return;
      }
      message(problem(reason), true);
    }
  }
  function reset() {
    get('preset-note').textContent = '';
    get<HTMLDetailsElement>('image-presets').open = get<HTMLDetailsElement>('batch').open = false;
    suggested = undefined;
    measure.value = 'px';
    width.step = height.step = '1';
    width.min = height.min = '1';
    fit.value = 'contain';
    minimum.value = maximum.value = '';
    dpi.value = '300';
    automatic.checked = true;
    finishWidth.value = finishHeight.value = finishMax.value = '';
    finishFit.value = 'contain';
    checker.reset();
    release();
    drop.classList.remove('dragging');
    limit.value = '20';
    unit.value = '1000';
    quality.value = '92';
    convertQuality.value = '92';
    convertFormat.value = 'image/jpeg';
    fill.value = '#ffffff';
    codec.value = 'image/jpeg';
    get<HTMLDetailsElement>('encoding').open = false;
    filePicker.value = '';
    paint();
  }
  submit.onclick = () => void compress();
  get('crop-go').onclick = () => submit.click();
  smaller.onclick = () => void compress(true);
  quickDownload.onclick = () => {
    if (outputUrl && !download.hidden) download.click();
  };
  for (const button of quickSizes) {
    button.onclick = () => {
      const amount = button.dataset['cap']!;
      if (unit.value === '1000' && limit.value === amount) return;
      limit.value = amount;
      unit.value = '1000';
      const repeat = !!outputUrl || busy;
      invalidate();
      if (repeat && !exact.hasAttribute('href')) void compress();
    };
  }
  demo.onclick = async () => {
    if (
      original() ||
      (route !== '#check' && route !== '#compress' && !resizing && !cropping && !converting)
    )
      return;
    const path = route;
    const ticket = revision;
    demo.disabled = true;
    try {
      const { sampleImage } = await import('./image-sample');
      const sample = await sampleImage(path === '#convert');
      if (ticket !== revision || route !== path || get('workspace').hidden) return;
      await inspect(sample);
      if (original() === sample && route === '#compress' && !get('workspace').hidden)
        await compress();
    } catch {
      if (ticket === revision && route === path)
        message('Sample unavailable. Choose an image to continue.', true);
    } finally {
      demo.disabled = false;
    }
  };
  get('send-check').onclick = () => {
    if (generated) {
      checker.setOutput(
        output.naturalWidth,
        output.naturalHeight,
        generated.type,
        finishing()
          ? (finishCap() ?? undefined)
          : route === '#compress'
            ? (cap() ?? undefined)
            : resizing && maximum.value
              ? (resizeLimit() ?? undefined)
              : undefined,
        resizing ? minimum.valueAsNumber * 1000 : undefined,
        resizing && generated.type === 'image/jpeg' ? dpi.valueAsNumber : undefined,
      );
      void inspect(generated, previous ?? original(), '#check');
    }
  };
  get('send-convert').onclick = () => {
    if (resized) void inspect(resized, previous ?? original(), '#convert');
  };
  get('send-resized').onclick = () => {
    if (resized) void inspect(resized, previous ?? original(), '#compress');
  };
  get('send-crop').onclick = () => {
    if (resized && cropping) void inspect(resized, previous ?? original(), '#resize');
  };
  get('undo-resize').onclick = () => {
    if (previous) void inspect(previous, undefined, restoreRoute);
  };
  cancel.onclick = () => {
    invalidate();
    message(
      (converting ? 'Conversion' : cropping ? 'Crop' : resizing ? 'Resize' : 'Compression') +
        ' cancelled. Your original is unchanged.',
    );
    submit.focus();
  };
  clear.onclick = () => {
    reset();
    get('workspace-heading').focus();
  };
  window.addEventListener('pagehide', reset);
  convertFormat.onchange = fill.oninput = convertQuality.oninput = invalidate;
  limit.oninput = unit.onchange = quality.oninput = codec.onchange = invalidate;
  document
    .querySelectorAll<HTMLElement>('[data-pick]')
    .forEach((el) => (el.onclick = () => filePicker.click()));
  filePicker.onchange = () => {
    const files = Array.from(filePicker.files ?? []);
    const file = files[0];
    filePicker.value = '';
    if (file && route === '#check' && !get('workspace').hidden) return void checker.open(files);
    if (file && get('workspace').hidden && /\.docx?$/i.test(file.name)) openWord(file);
    else if (file) void inspect(file);
  };
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
  drop.ondragover = () => drop.classList.add('dragging');
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = (e) => {
    drop.classList.remove('dragging');
    const files = e.dataTransfer?.files;
    if (files?.length && route === '#check') void checker.open(Array.from(files));
    else if (files?.length === 1 && files[0]) void inspect(files[0]);
    else {
      result.dataset['error'] = 'true';
      result.textContent = 'Choose one file at a time.';
    }
  };
  reset();
  return {
    reset,
    mode,
    leaveChecker() {
      if (route === '#check') checker.stop();
      filePicker.multiple = false;
      filePicker.accept = '';
    },
    setWorkflow(active: boolean) {
      if (active === workflow) return;
      workflow = active;
      if (cropping) invalidate();
    },
    suggest({ cap: target, dimensions }: Intent) {
      if (original()) return;
      suggested = dimensions;
      if (dimensions) {
        width.step = height.step = width.min = height.min = '1';
        measure.value = 'px';
        maximum.value = target ? String((target.amount * target.unit) / 1000) : '';
      }
      if (target) {
        limit.value = String(target.amount);
        unit.value = String(target.unit);
      }
      check();
    },
    forward(path: string) {
      if (!generated || path === route) return false;
      if (path === '#check') get('send-check').click();
      else if (['#resize', '#compress', '#convert'].includes(path))
        void inspect(generated, previous ?? original(), path);
      else return false;
      return true;
    },
    openFile(file: File) {
      if (original() && !window.confirm('Replace the current file and unsaved image edits?'))
        return;
      void inspect(file);
    },
    replace(file: File, path: string) {
      if (
        original() &&
        !window.confirm(
          'Replace the current file and its unsaved edits? Kept results stay in Workspace.',
        )
      )
        return;
      reset();
      void inspect(file, undefined, path);
    },
    result: () => generated,
    pdf: () => (detected === 'PDF' ? original() : undefined),
  };
}
