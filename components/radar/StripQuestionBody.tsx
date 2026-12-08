import { askBody, type AskBlock, type Span } from "./askBody";
import { keepHyphens } from "./displayText";
import { Isolated } from "./Isolated";

function Spans({ spans }: { spans: Span[] }) {
  return <>{spans.map((span, i) => span.strong ? <strong key={i}><Isolated text={keepHyphens(span.text)} /></strong> : <Isolated key={i} text={keepHyphens(span.text)} />)}</>;
}

function Block({ block }: { block: AskBlock }) {
  if (block.kind === "text") return <p dir="auto"><Spans spans={block.spans} /></p>;
  if (block.kind === "quote") return <blockquote dir="auto" className="radar-ask-strip-quote">{block.text}</blockquote>;
  const items = block.items.map((item, i) => <li key={i} dir="auto"><Spans spans={item} /></li>);
  if (block.marker === "bullet") return <ul className="radar-ask-strip-list">{items}</ul>;
  return <ol className="radar-ask-strip-list" type={block.marker === "letter" ? "a" : "1"} start={block.start}>{items}</ol>;
}

export function StripQuestionBody({ question, title }: { question: string; title?: string | null }) {
  const { title: heading, blocks, asking, requirement } = askBody(question, title);
  const body = <div className="radar-ask-strip-ask-body">
    {blocks.length ? <div className="radar-ask-strip-question-body">{blocks.map((block, i) => <Block key={i} block={block} />)}</div> : null}
    {asking ? <p dir="auto" className="radar-ask-strip-asking"><Isolated text={keepHyphens(asking)} /></p> : null}
    {requirement ? <p dir="auto" className="radar-ask-strip-requirement"><strong>Requirement</strong> <Isolated text={keepHyphens(requirement)} /></p> : null}
  </div>;
  if (!heading) return body;
  return <details className="radar-ask-strip-question radar-ask-strip-topic" open><summary dir="auto"><Isolated text={keepHyphens(heading)} /></summary>{body}</details>;
}
