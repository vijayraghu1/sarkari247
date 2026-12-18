// Each group uses a common scale so ratios are exact integers. Temperature
// offsets are in hundredths of the input unit, measured from absolute zero.
type Unit = readonly [symbol: string, name: string, scale: number, offset?: number];
export const groups: Readonly<Record<string, readonly Unit[]>> = {
  Length: [
    ['in', 'Inch', 25400],
    ['cm', 'Centimetre', 10000],
    ['mm', 'Millimetre', 1000],
    ['m', 'Metre', 1000000],
    ['km', 'Kilometre', 1000000000],
    ['ft', 'Foot', 304800],
    ['yd', 'Yard', 914400],
    ['mi', 'Mile', 1609344000],
    ['µm', 'Micrometre', 1],
  ],
  Mass: [
    ['kg', 'Kilogram', 1e12],
    ['lb', 'Pound', 453592370000],
    ['g', 'Gram', 1e9],
    ['mg', 'Milligram', 1e6],
    ['oz', 'Ounce', 28349523125],
    ['q', 'Metric quintal', 1e14],
    ['t', 'Tonne', 1e15],
  ],
  Temperature: [
    ['°C', 'Celsius', 9, 27315],
    ['°F', 'Fahrenheit', 5, 45967],
    ['K', 'Kelvin', 9, 0],
  ],
  Area: [
    ['m²', 'Square metre', 100000000],
    ['ft²', 'Square foot', 9290304],
    ['cm²', 'Square centimetre', 10000],
    ['in²', 'Square inch', 64516],
    ['yd²', 'Square yard', 83612736],
    ['ha', 'Hectare', 1000000000000],
    ['ac', 'International acre', 404685642240],
    ['km²', 'Square kilometre', 100000000000000],
  ],
  Volume: [
    ['L', 'Litre', 1000000000],
    ['mL', 'Millilitre', 1000000],
    ['m³', 'Cubic metre', 1000000000000],
    ['cm³', 'Cubic centimetre', 1000000],
    ['ft³', 'Cubic foot', 28316846592],
    ['US gal', 'US liquid gallon', 3785411784],
    ['imp gal', 'Imperial gallon', 4546090000],
  ],
  Speed: [
    ['km/h', 'Kilometres per hour', 1000000],
    ['m/s', 'Metres per second', 3600000],
    ['mph', 'Miles per hour', 1609344],
    ['kn', 'Knot', 1852000],
    ['ft/s', 'Feet per second', 1097280],
  ],
  Time: [
    ['h', 'Hour', 3600000],
    ['min', 'Minute', 60000],
    ['s', 'Second', 1000],
    ['ms', 'Millisecond', 1],
    ['d', 'Day', 86400000],
    ['wk', 'Week', 604800000],
  ],
  'Data storage': [
    ['MB', 'Megabyte', 8000000],
    ['KB', 'Kilobyte', 8000],
    ['GB', 'Gigabyte', 8000000000],
    ['TB', 'Terabyte', 8000000000000],
    ['B', 'Byte', 8],
    ['bit', 'Bit', 1],
    ['KiB', 'Kibibyte', 8192],
    ['MiB', 'Mebibyte', 8388608],
    ['GiB', 'Gibibyte', 8589934592],
    ['TiB', 'Tebibyte', 8796093022208],
  ],
  Pressure: [
    ['bar', 'Bar', 100000],
    ['kPa', 'Kilopascal', 1000],
    ['Pa', 'Pascal', 1],
    ['MPa', 'Megapascal', 1000000],
    ['atm', 'Standard atmosphere', 101325],
    ['hPa', 'Hectopascal', 100],
  ],
  Energy: [
    ['kWh', 'Kilowatt-hour', 3600000000],
    ['J', 'Joule', 1000],
    ['kJ', 'Kilojoule', 1000000],
    ['Wh', 'Watt-hour', 3600000],
    ['cal', 'Thermochemical calorie', 4184],
    ['kcal', 'Kilocalorie', 4184000],
  ],
  Power: [
    ['kW', 'Kilowatt', 1000000],
    ['W', 'Watt', 1000],
    ['mW', 'Milliwatt', 1],
    ['MW', 'Megawatt', 1000000000],
  ],
  Frequency: [
    ['MHz', 'Megahertz', 1000000],
    ['Hz', 'Hertz', 1],
    ['kHz', 'Kilohertz', 1000],
    ['GHz', 'Gigahertz', 1000000000],
  ],
};

// Round the final fraction just once, keeping up to 12 significant digits.
function display(n: bigint, d: bigint) {
  if (n === 0n) return '0';
  const sign = n < 0n ? '-' : '';
  if (n < 0n) n = -n;
  let exponent = 0;
  while (n >= 10n * d) {
    d *= 10n;
    exponent++;
  }
  while (n < d) {
    n *= 10n;
    exponent--;
  }
  let digits = ((n * 100000000000n + d / 2n) / d).toString();
  if (digits.length > 12) exponent++;
  digits = digits.replace(/0+$/, '');
  const point = exponent + 1;
  if (point <= 0) return sign + '0.' + '0'.repeat(-point) + digits;
  if (point >= digits.length) return sign + digits.padEnd(point, '0');
  return sign + digits.slice(0, point) + '.' + digits.slice(point);
}

export function convertUnit(raw: string, group: string, from: string, to: string) {
  const units = Object.hasOwn(groups, group) ? groups[group] : undefined;
  const source = units?.find(([id]) => id === from);
  const target = units?.find(([id]) => id === to);
  if (!source || !target) return { error: 'Choose units from the same category.' } as const;
  const value = raw.trim();
  if (value.length > 32 || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value))
    return {
      error: 'Enter a number with up to 32 characters. Use a decimal point and no commas.',
    } as const;
  const decimals = value.split('.')[1]?.length ?? 0;
  const denominator = 10n ** BigInt(decimals);
  const n = BigInt(value.replace('.', '')) * 100n + BigInt(source[3] ?? 0) * denominator;
  if (source[3] !== undefined && n < 0n)
    return { error: 'Temperature cannot be below absolute zero (0 K).' } as const;
  const d = denominator * BigInt(target[2]);
  return { value: display(n * BigInt(source[2]) - BigInt(target[3] ?? 0) * d, d * 100n) };
}
