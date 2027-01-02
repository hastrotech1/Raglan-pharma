type Cell = string | number | null | undefined;

/** One cell. A leading =, +, - or @ would run as a formula in a spreadsheet, so text gets a quote mark. */
function cell(value: Cell): string {
  if (typeof value === 'number') return String(value);
  const text = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const toCsv = (rows: Cell[][]) => rows.map((row) => row.map(cell).join(',')).join('\r\n');

/** Saves a file to the person's computer. */
export function saveFile(name: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The mark at the start makes Excel read pound signs and accents correctly. */
export const saveCsv = (name: string, rows: Cell[][]) => saveFile(name, `\uFEFF${toCsv(rows)}`, 'text/csv;charset=utf-8');
