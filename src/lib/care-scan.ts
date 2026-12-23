export type CareDraft = { title: string; date: string; source: string };

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const datePattern =
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4})\b/gi;

// Avoid browser locale parsing. Never guess an ambiguous day/month or a century.
export function readCareDate(line: string): string {
  const hits = line.match(datePattern);
  if (hits?.length !== 1) return '';
  const parts = hits[0].toLowerCase().split(/[/ .-]+/);
  let [day, month, year] = parts.map(Number);
  if (parts[0].length === 4) [year, month, day] = parts.map(Number);
  else if (Number.isNaN(month)) month = months.indexOf(parts[1].slice(0, 3)) + 1;
  else if (day <= 12) return '';
  if (
    year < 2000 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate()
  )
    return '';
  return [year, month, day].map((n) => String(n).padStart(2, '0')).join('-');
}

// Extract explicit return instructions only. Never infer intervals or treatments.
export function careDrafts(text: string): CareDraft[] {
  const drafts: CareDraft[] = [];
  for (const line of new Set(text.split(/\r?\n/).map((s) => s.trim().replace(/\s+/g, ' ')))) {
    if (line.length > 140 || !/\d/.test(line)) continue;
    if (
      /\b(?:no|not|never|unless|if|cancel\w*|previous|last|given|completed|dose\w*|tablets?|medication|administer)\b|\d\s*(?:mg|ml|mcg|units?)\b/i.test(
        line,
      )
    )
      continue;
    if (!/\b(?:follow[ -]?up|return|recheck|review|next|due|appointment)\b/i.test(line)) continue;
    const vaccine = /\b(?:vaccin\w*|booster|rabies)\b/i.test(line);
    if (
      !vaccine &&
      !/\b(?:follow[ -]?up|return|recheck|review|appointment|vet visit)\b/i.test(line)
    )
      continue;
    drafts.push({
      title: vaccine ? 'Vaccination follow-up' : 'Vet follow-up',
      date: readCareDate(line),
      source: line,
    });
    if (drafts.length === 10) break;
  }
  return drafts;
}
