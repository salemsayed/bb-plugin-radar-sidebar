const DIRECTIVE_LINE = /^::[a-z][\w-]*\{[^}\n]*\}$/i;

export const isChatDirective = (line: string): boolean => DIRECTIVE_LINE.test(line.trim());

export function withoutChatDirectives(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !isChatDirective(line))
    .join("\n");
}
