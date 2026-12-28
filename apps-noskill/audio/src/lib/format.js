export function fmtGain(db) {
  return (db > 0 ? '+' : '') + db.toFixed(1) + ' dB';
}

export function fmtDb(lin) {
  if (lin <= 1e-5) return '-∞';
  return (20 * Math.log10(lin)).toFixed(1);
}

export function fmtBytes(n) {
  if (n > 1048576) return (n / 1048576).toFixed(1) + ' MB';
  return (n / 1024).toFixed(0) + ' KB';
}
