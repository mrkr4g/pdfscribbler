export function parsePageSelection(text: string, pageCount: number): number[] {
  const pages = new Set<number>();
  for (const part of text.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    if (!match) throw new Error('Enter page numbers or ranges, such as 2-4, 7, 9.');
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    if (first < 1 || last > pageCount || first > pageCount || last < 1) {
      throw new Error(`Choose pages between 1 and ${pageCount}.`);
    }
    if (last < first) throw new Error('Start each range with the smaller page number.');
    for (let page = first; page <= last; page++) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}
