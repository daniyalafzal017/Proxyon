import crypto from 'node:crypto';
import type { ChatCompletionRequest } from './gateway.schema';

export interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: 'assistant';
      content: string | null;
      tool_calls?: OpenAiToolCall[];
    };
    finish_reason: 'stop' | 'tool_calls';
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  aegistrace_mock?: boolean;
}

export function estimateTokenCount(value: unknown): number {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return Math.max(1, Math.ceil(text.length / 4));
}

function getLastUserContent(messages: ChatCompletionRequest['messages']): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg?.role === 'user') {
      if (typeof msg.content === 'string') {
        return msg.content;
      }
      if (Array.isArray(msg.content)) {
        return JSON.stringify(msg.content);
      }
    }
  }
  return '';
}

function buildMockToolCalls(
  request: ChatCompletionRequest,
  lastUserPrompt: string,
): OpenAiToolCall[] | undefined {
  if (!request.tools || request.tools.length === 0) {
    return undefined;
  }

  const firstTool = request.tools.find((tool) => tool.function?.name);
  if (!firstTool?.function?.name) {
    return undefined;
  }

  const toolName = firstTool.function.name;
  const mockArgs: Record<string, unknown> = {
    input: lastUserPrompt.slice(0, 240) || 'demo-input',
  };

  return [
    {
      id: `call_${crypto.randomBytes(8).toString('hex')}`,
      type: 'function',
      function: {
        name: toolName,
        arguments: JSON.stringify(mockArgs),
      },
    },
  ];
}

export function buildMockChatCompletion(
  request: ChatCompletionRequest,
): ChatCompletionResponse {
  const lastUserContent = getLastUserContent(request.messages);
  const promptTokens = estimateTokenCount(request.messages);
  const mockToolCalls = buildMockToolCalls(request, lastUserContent);

  if (mockToolCalls && mockToolCalls.length > 0) {
    const completionTokens = estimateTokenCount(mockToolCalls);
    return {
      id: `chatcmpl-mock-${crypto.randomBytes(8).toString('hex')}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: request.model,
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: null,
            tool_calls: mockToolCalls,
          },
          finish_reason: 'tool_calls',
        },
      ],
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens,
      },
      aegistrace_mock: true,
    };
  }

  const preview =
    lastUserContent.length > 160
      ? `${lastUserContent.slice(0, 160)}...`
      : lastUserContent || 'your request';

  const replyText = `[AegisTrace Mock Response for ${request.model}] Received and processed sanitized prompt: "${preview}"`;
  const completionTokens = estimateTokenCount(replyText);

  return {
    id: `chatcmpl-mock-${crypto.randomBytes(8).toString('hex')}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: request.model,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: replyText,
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
    },
    aegistrace_mock: true,
  };
}
