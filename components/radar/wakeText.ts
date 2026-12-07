const REVIEW_LEAD = /\b(?:Morning|Evening|Nightly|Daily|Weekly) review:\s*/gi;
const HELD = /\b(?:the )?completion checker held (?:this|the) result\b[^(.·]*?(?:\(([^)]*)\))?\s*(?:[.;]|(?=\s*·)|$)/gi;
const LOOK_AGAIN = /\s*\bLook again with fresh eyes\b[^·]*?(?=\s*·|$)/gi;
const NO_REPOST = /\s*\bDo not repost the result to \w+\.?/gi;
const MISSING = /^missing proof for (one|\d+) requirements?$/i;

function heldWords(aside: string | undefined): string {
  const missing = MISSING.exec(aside?.trim() ?? "");
  if (missing) return missing[1]!.toLowerCase() === "one" || missing[1] === "1" ? "Needs proof for one requirement." : `Needs proof for ${missing[1]} requirements.`;
  if (/\bnot accepted\b/i.test(aside ?? "")) return "Completion check did not accept the result.";
  return "Completion check retry.";
}

export function plainWake(text: string): string {
  if (!/completion checker|fresh eyes/i.test(text)) return text;
  return text
    .replace(LOOK_AGAIN, "")
    .replace(NO_REPOST, "")
    .replace(REVIEW_LEAD, "")
    .replace(HELD, (_, aside: string | undefined) => heldWords(aside))
    .replace(/\s{2,}/g, " ")
    .replace(/\.\s*(?=·|$)/g, match => match.replace(".", ""))
    .trim();
}
