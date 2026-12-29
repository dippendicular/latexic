// Exact decimal numbers, as they are written. Binary numbers round 1.005 to 1.00, which would be a wrong finding or a wrong table.
/** "−1,234.50" → { sign, digits: 123450n, places: 2 }; null when it is no number. */
function decimal(text) {
  const s = String(text).replace(/[−–]/g, '-').replace(/\{,\}|\\,|(?<=\d)[, ](?=\d{3}(?!\d))/g, '').trim();
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,3}))?$/.exec(s);
  if (!m || !(m[2] || m[3])) return null;
  let digits = BigInt(`${m[2]}${m[3] ?? ''}` || '0');
  let places = (m[3] ?? '').length - Number(m[4] ?? 0);
  if (places < 0) { digits *= 10n ** BigInt(-places); places = 0; }
  return { sign: m[1] === '-' ? -1 : 1, digits, places };
}
const tenTo = (n) => 10n ** BigInt(n);
/** Rounds half away from zero, as people do in papers. */
function roundTo(d, places) {
  if (d.places <= places) return { ...d, digits: d.digits * tenTo(places - d.places), places };
  const cut = tenTo(d.places - places);
  return { ...d, digits: (d.digits + cut / 2n) / cut, places };
}
function writeDecimal({ sign, digits, places }) {
  const s = String(digits).padStart(places + 1, '0');
  return `${sign < 0 && digits !== 0n ? '-' : ''}${s.slice(0, s.length - places)}${places ? `.${s.slice(-places)}` : ''}`;
}
const shift = (d, by) => (by >= 0 && d.places >= by ? { ...d, places: d.places - by } : by >= 0 ? { ...d, digits: d.digits * tenTo(by - d.places), places: 0 } : { ...d, places: d.places - by });
const signed = (d) => (d.sign < 0 ? -d.digits : d.digits);
/** a + b, a - b and so on, without losing a digit. */
function addDecimals(list) {
  const places = Math.max(0, ...list.map((d) => d.places));
  const sum = list.reduce((n, d) => n + signed(d) * tenTo(places - d.places), 0n);
  return { sign: sum < 0n ? -1 : 1, digits: sum < 0n ? -sum : sum, places };
}
const toNumber = (d) => Number(writeDecimal(d));
