// The interrupted result each call without a result gets when the conversation is read again (interruptedCalls.ts).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isToolError } from '@tensorpass/aiconnect';
import type { ChatMessage, ToolCall } from '@tensorpass/aiconnect';
import { INTERRUPTED_RESULT, withInterruptedResults } from './interruptedCalls.ts';

const ORDER: ToolCall = { id: 'o1', name: 'place_order', arguments: { title: 'Piranesi' } };
const SEARCH: ToolCall = { id: 's1', name: 'search_books', arguments: { mood: 'calm' } };

const result = (call: ToolCall, content: string): ChatMessage => (
  { role: 'tool', toolCallId: call.id, name: call.name, content });

test('the interrupted result is a tool error that says the outcome is unknown', () => {
  assert.equal(isToolError(INTERRUPTED_RESULT), true);
  assert.equal(INTERRUPTED_RESULT,
    'Tool error: This action was interrupted. Its outcome is unknown; check before doing it again.');
});

test('a call with no result gets the interrupted result after the results its answer has', () => {
  const messages: ChatMessage[] = [
    { role: 'user', content: 'Order Piranesi and find a calm book' },
    { role: 'assistant', content: 'Ordering.', toolCalls: [SEARCH, ORDER] },
    result(SEARCH, '["Piranesi"]'),
  ];
  assert.deepEqual(withInterruptedResults(messages), [...messages, result(ORDER, INTERRUPTED_RESULT)]);
});

test('an earlier answer\'s missing result joins its own results, before the messages after them', () => {
  const messages: ChatMessage[] = [
    { role: 'user', content: 'Order Piranesi' },
    { role: 'assistant', content: '', toolCalls: [ORDER] },
    { role: 'user', content: 'Did it go through?' },
    { role: 'assistant', content: 'Let me check.' },
  ];
  assert.deepEqual(withInterruptedResults(messages), [
    messages[0], messages[1], result(ORDER, INTERRUPTED_RESULT), messages[2], messages[3],
  ]);
});

test('a conversation whose calls all have results is returned as it is', () => {
  const messages: ChatMessage[] = [
    { role: 'user', content: 'Order Piranesi' },
    { role: 'assistant', content: '', toolCalls: [ORDER] },
    result(ORDER, '{"order":1}'),
    { role: 'assistant', content: 'Order 1 is placed.' },
  ];
  assert.equal(withInterruptedResults(messages), messages);
});

test('a result answers only the answer it follows, so a later call that reuses its id still gets one', () => {
  const dreamy: ToolCall = { id: 'call_0', name: 'search_books', arguments: { mood: 'dreamy' } };
  const cosy: ToolCall = { id: 'call_0', name: 'search_books', arguments: { mood: 'cosy' } };
  const messages: ChatMessage[] = [
    { role: 'user', content: 'Find one dreamy book, then one cosy book.' },
    { role: 'assistant', content: '', toolCalls: [dreamy] },
    result(dreamy, 'Piranesi'),
    { role: 'assistant', content: '', toolCalls: [cosy] },
  ];
  assert.deepEqual(withInterruptedResults(messages), [...messages, result(cosy, INTERRUPTED_RESULT)]);
  assert.deepEqual(withInterruptedResults(messages, true), messages);
});
