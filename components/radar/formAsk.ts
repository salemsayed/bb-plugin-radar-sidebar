const FIELD_MAX = 60;
const NAMES_SHOWN = 3;
const OPTION_SPLIT = /\s+\/\s+/;
const UPPER_START = /^\p{Lu}/u;

export interface FormAsk { headline: string; summary: string }

function choiceLabel(line: string): string | null {
  const [first = "", ...rest] = line.split(OPTION_SPLIT);
  const words = first.trim().split(/\s+/);
  const ends = words.findIndex((word, i) => i < words.length - 1 && /[?:]$/.test(word));
  if (ends >= 0) return words.slice(0, ends + 1).join(" ").replace(/[:]$/, "");
  if (!rest.every(option => UPPER_START.test(option.trim()))) return null;
  const at = words.findIndex((word, i) => i > 0 && UPPER_START.test(word));
  return at > 0 ? words.slice(0, at).join(" ") : null;
}

function fieldLabel(line: string): string | null {
  if (OPTION_SPLIT.test(line)) return choiceLabel(line);
  return line.length <= FIELD_MAX && !/[.!]\s/.test(line) ? line.replace(/[:]$/, "") : null;
}

function isField(line: string): boolean {
  return OPTION_SPLIT.test(line) || line.length <= FIELD_MAX && !/[.!]\s|[.!]$/.test(line);
}

function summaryOf(labels: readonly (string | null)[]): string {
  const count = `${labels.length} ${labels.length === 1 ? "question" : "questions"}`;
  if (!labels.every(Boolean)) return count;
  const shown = labels.slice(0, NAMES_SHOWN).join(" \u00b7 ");
  const more = labels.length > NAMES_SHOWN ? ` and ${labels.length - NAMES_SHOWN} more` : "";
  return `${count}: ${shown}${more}`;
}

export function formAsk(question: string | undefined): FormAsk | null {
  if (!question?.includes("\n")) return null;
  const [headline = "", ...rest] = question.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!headline || !rest.length || !rest.every(isField)) return null;
  return { headline, summary: summaryOf(rest.map(fieldLabel)) };
}

export function formLine(question: string): string {
  const form = formAsk(question);
  if (form) return `${form.headline} · ${form.summary}`;
  const [head = "", ...rest] = question.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return rest.length ? `${head} · ${rest.join(" ")}` : head;
}
