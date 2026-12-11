const STACK_AT = 22;

export function stacked(options: readonly string[]): boolean {
  return options.length > 2 || options.some(option => option.length > STACK_AT);
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function clock(at: number, now: number, locale = "en-GB"): string {
  const date = new Date(at);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
  if (sameDay(date, new Date(now))) return time;
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(date);
  return `${day}, ${time}`;
}

const RTL_FIRST = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u;

export function direction(text: string): "rtl" | "ltr" {
  return RTL_FIRST.test(text) ? "rtl" : "ltr";
}

export function choicesOf(options: readonly string[], recommend: string | null): string[] {
  return recommend && !options.includes(recommend) ? [recommend, ...options] : [...options];
}

export function formAnswer(fields: readonly { key: string; label: string }[], values: Readonly<Record<string, string>>): string | null {
  const lines: string[] = [];
  for (const field of fields) {
    const value = (values[field.key] ?? "").trim();
    if (value === "") return null;
    lines.push(`${field.label}: ${value}`);
  }
  return lines.length ? lines.join("\n") : null;
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function staleText(since: number | null, now: number): string {
  return since === null ? "Not loaded yet" : `Not updated since ${clock(since, now)}`;
}

export function deskHref(id: string): string {
  return `/plugins/desks/desks/${encodeURIComponent(id)}`;
}
