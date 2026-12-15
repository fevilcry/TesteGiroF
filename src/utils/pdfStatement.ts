/**
 * Extracts readable row-ordered text from a bank statement PDF entirely client-side.
 * Uses pdfjs-dist loaded lazily so the main bundle stays light.
 */
export async function extractTextFromPdfFile(file: File): Promise<string> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const lines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    const rows: { y: number; items: { x: number; str: string }[] }[] = [];

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
      const str = rawItem.str.trim();
      if (!str) continue;

      const x = Array.isArray(rawItem.transform) ? Number(rawItem.transform[4]) || 0 : 0;
      const y = Array.isArray(rawItem.transform) ? Number(rawItem.transform[5]) || 0 : 0;

      let row = rows.find((r) => Math.abs(r.y - y) <= 3.5);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, str });
    }

    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      const line = row.items.map((item) => item.str).join(' ').trim();
      if (line) lines.push(line);
    }
  }

  return lines.join('\n');
}
