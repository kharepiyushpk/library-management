import {
  MESSAGE_TEMPLATES,
  type MessageKind,
  type MessageLanguage,
} from '../constants/messages.js';

/** Fills a template's {{1}}, {{2}} … with the values, in order. */
export function renderMessage(
  kind: MessageKind,
  language: MessageLanguage,
  params: string[],
): string {
  return MESSAGE_TEMPLATES[kind].text[language].replace(
    /\{\{(\d+)\}\}/g,
    (_, n: string) => params[Number(n) - 1] ?? '',
  );
}
