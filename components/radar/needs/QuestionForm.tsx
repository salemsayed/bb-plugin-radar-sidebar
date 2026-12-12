import type { Question } from "@/lib/bots/shapes";
import { formAnswer, MAX_ANSWER, stacked } from "@/lib/bots/words";

type Field = Question["body"]["fields"][number];

export function QuestionForm({ fields, dir, busy, sending, values, onChange, onSend }: {
  values: Readonly<Record<string, string>>; onChange: (values: Readonly<Record<string, string>>) => void;
  fields: readonly Field[]; dir: "rtl" | "ltr"; busy: boolean; sending: boolean; onSend: (answer: string) => void;
}) {
  const set = (key: string, value: string) => onChange({ ...values, [key]: value });
  const answer = formAnswer(fields, values);
  const answered = fields.filter(field => (values[field.key] ?? "").trim() !== "").length;
  return <div className="rw-fields" dir={dir}>
    {fields.map(field => <fieldset key={field.key} className="rw-field" disabled={busy}>
      <legend>{field.label}</legend>
      {field.options.length > 0
        ? <div className="rw-picks" data-stacked={stacked(field.options) || undefined}>
          {field.options.map(option => <button key={option} type="button" className="rw-pick" aria-pressed={values[field.key] === option}
            onClick={() => set(field.key, values[field.key] === option ? "" : option)}>
            <bdi dir="auto">{option}</bdi>
          </button>)}
        </div>
        : <input className="rw-input" dir="auto" aria-label={field.label} value={values[field.key] ?? ""} onChange={event => set(field.key, event.target.value)} />}
    </fieldset>)}
    <div className="rw-fields-send">
      <button type="button" className="rw-option" data-suggested disabled={busy || answer === null || answer.length > MAX_ANSWER} aria-busy={sending || undefined}
        onClick={() => { if (answer !== null) onSend(answer); }}>Send answers</button>
      {answer === null ? <span className="rw-fields-left" aria-live="polite">{`${answered} of ${fields.length} answered`}</span> : null}
    </div>
    {answer && answer.length > MAX_ANSWER ? <span className="rw-note" role="alert">Shorten your answers by {answer.length - MAX_ANSWER} characters.</span> : null}
  </div>;
}
