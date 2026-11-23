export interface ParsedSummary {
  positive: string[];
  negative: string[];
}

const LIST_LINE = /^([-*•]\s|[\d۰-۹]+[.)]\s+)/;
const NEGATIVE_SPLIT_PATTERNS = [
  /\n\s*نکات\s+منفی\b[^\n]*/i,
  /\n\s*منفی\s*[(（:][^\n]*/i,
  /\n\s*منفی\s*:\s*(?:\n|$)/i,
  /\n\s*Negative\s*:?\s*(?:\n|$)/i,
];

const normalize = (output: string) =>
  String(output)
    .replace(/\r\n/g, '\n')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .trim();

const sectionKind = (line: string): 'positive' | 'negative' | null => {
  const trimmed = line.trim();
  if (!trimmed || /^[-*•]/.test(trimmed) || /^[\d۰-۹]+[.)]/.test(trimmed)) return null;
  if (/^نکات\s+مثبت\s+و\s+منفی/i.test(trimmed)) return null;
  if (/^نکات\s+مثبت/i.test(trimmed) || /^مثبت(\s|[(（:]|$)/i.test(trimmed)) return 'positive';
  if (/^نکات\s+منفی/i.test(trimmed) || /^منفی(\s|[(（:]|$)/i.test(trimmed) || /^negative/i.test(trimmed)) return 'negative';
  return null;
};

const isListLine = (line: string) => Boolean(line) && !sectionKind(line) && (LIST_LINE.test(line) || (line.startsWith('-') && line.length > 1));

const itemText = (line: string) => line.replace(/^[-*•]\s*/, '').replace(/^[\d۰-۹]+[.)]\s+/, '').trim();

const extractItems = (text: string): string[] => {
  const items: string[] = [];
  text.split('\n').forEach(raw => {
    const line = raw.trim();
    if (!line || sectionKind(line)) return;
    const inline = line.match(/^(?:نکات\s+)?(?:مثبت|منفی)\b[^:]*:\s*(.+)$/i);
    if (inline) {
      const rest = inline[1].trim();
      if (isListLine(rest)) items.push(itemText(rest));
      return;
    }
    if (isListLine(line)) items.push(itemText(line));
  });
  return items;
};

/** Splits the AI summary text into positive / negative bullet lists. */
export const parseSummaryOutput = (output: string): ParsedSummary => {
  const text = normalize(output);

  for (const pattern of NEGATIVE_SPLIT_PATTERNS) {
    const match = text.match(pattern);
    if (match?.index != null && match.index > 0) {
      return { positive: extractItems(text.slice(0, match.index)), negative: extractItems(text.slice(match.index)) };
    }
  }

  const lines = text.split('\n');
  const splitIndex = lines.findIndex(line => sectionKind(line) === 'negative');
  if (splitIndex === -1) return { positive: extractItems(text), negative: [] };
  return {
    positive: extractItems(lines.slice(0, splitIndex).join('\n')),
    negative: extractItems(lines.slice(splitIndex).join('\n')),
  };
};

/** One AI bullet as a short chip: its first clause («برخورد خوب، محترمانه و …» → «برخورد خوب»). */
export const shortPoint = (point: string): string => {
  const first = point.split(/[،,؛;]/)[0].trim();
  const head = first.split(/\s+و\s+/)[0].trim();
  // keep «و» when cutting there would leave a single word («صبوری و حوصله در …» → «صبوری و حوصله»)
  const words = head.split(/\s+/).length;
  if (words > 1 || head === first) return head;
  return first.split(/\s+/).slice(0, 3).join(' ');
};

/** Up to `limit` short, distinct chips from AI bullets. */
export const shortPoints = (points: string[], limit = 4): string[] =>
  Array.from(new Set(points.map(shortPoint).filter(Boolean))).slice(0, limit);
