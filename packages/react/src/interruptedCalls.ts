// The tool calls a conversation holds with no result: the chat saved the model's answer that asked for them before
// they ran (runRecord.ts), and the page closed, or the answer stopped, before their result came. Such a call may have
// acted on the site's server, so the chat never deletes it and never runs it again. Each one gets a tool result that
// says its outcome is unknown, flagged as a tool error, so the model checks before doing it again, and providers that
// refuse a call without a result, as Anthropic does with a 400, accept the conversation. A chat whose tool source can
// resume a call (`ToolSource.resume`), as `McpToolSource` does for a task its server keeps, leaves the calls of the
// last answer waiting (`waitingCalls`), for the next run to ask the source for their results.

import { toolError } from '@tensorpass/aiconnect';
import type { ChatMessage, ToolCall } from '@tensorpass/aiconnect';

export const INTERRUPTED_RESULT = toolError(
  'This action was interrupted. Its outcome is unknown; check before doing it again.',
);

export function interruptedResult(call: ToolCall): ChatMessage {
  return { role: 'tool', toolCallId: call.id, name: call.name, content: INTERRUPTED_RESULT };
}

// The ids of the calls that have a result in `messages`.
function answeredIds(messages: ChatMessage[]): Set<string> {
  return new Set(messages.flatMap((message) => (message.role === 'tool' ? [message.toolCallId] : [])));
}

// The calls of the last answer of `messages` that have no result: the messages end with that answer and the results
// it has.
export function waitingCalls(messages: ChatMessage[]): ToolCall[] {
  const last = messages.findLastIndex((message) => message.role !== 'tool');
  const answer = messages[last];
  if (answer?.role !== 'assistant') {
    return [];
  }
  const answered = answeredIds(messages.slice(last + 1));
  return (answer.toolCalls ?? []).filter((call) => !answered.has(call.id));
}

// The messages with an interrupted result after the results of each answer whose calls lack one, except the waiting
// calls of the last answer when `leavesWaiting` says so. The results of an answer follow it, so each missing one joins
// them before the next message that is not a tool result. A result answers only the answer it follows: providers that
// omit ids number the calls of each response from `call_0`, so another answer's call may share the id.
export function withInterruptedResults(messages: ChatMessage[], leavesWaiting = false): ChatMessage[] {
  const last = messages.findLastIndex((message) => message.role !== 'tool');
  const completed: ChatMessage[] = [];
  let missing: ChatMessage[] = [];
  for (const [index, message] of messages.entries()) {
    if (message.role !== 'tool') {
      completed.push(...missing);
      missing = [];
    }
    completed.push(message);
    if (message.role === 'assistant') {
      let end = index + 1;
      while (messages[end]?.role === 'tool') {
        end += 1;
      }
      const answered = answeredIds(messages.slice(index + 1, end));
      missing = (message.toolCalls ?? [])
        .filter((call) => !answered.has(call.id) && !(leavesWaiting && index === last))
        .map(interruptedResult);
    }
  }
  completed.push(...missing);
  return completed.length === messages.length ? messages : completed;
}
