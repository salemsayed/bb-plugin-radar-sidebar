import { askBody, type AskBlock } from "./askBody";
import { keepHyphens } from "./displayText";
import { Isolated } from "./Isolated";

function Block({ block }: { block: AskBlock }) {
  if (block.kind === "text") return <p dir="auto"><Isolated text={keepHyphens(block.text)} /></p>;
  const items = block.items.map((item, i) => <li key={i} dir="auto"><Isolated text={keepHyphens(item)} /></li>);
  return block.start === null ? <ul className="radar-ask-strip-list">{items}</ul> : <ol className="radar-ask-strip-list" start={block.start}>{items}</ol>;
}

export function StripQuestionBody({ question, title }: { question: string; title?: string | null }) {
  const { title: heading, blocks, asking } = askBody(question, title);
  const body = <div className="radar-ask-strip-ask-body">
    {blocks.length ? <div className="radar-ask-strip-question-body">{blocks.map((block, i) => <Block key={i} block={block} />)}</div> : null}
    {asking ? <p dir="auto" className="radar-ask-strip-asking"><Isolated text={keepHyphens(asking)} /></p> : null}
  </div>;
  if (!heading) return body;
  return <details className="radar-ask-strip-question radar-ask-strip-topic" open><summary dir="auto"><Isolated text={keepHyphens(heading)} /></summary>{body}</details>;
}
