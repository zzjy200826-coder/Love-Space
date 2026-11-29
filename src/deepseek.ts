import { isHostedSpace } from "./hostedProfile";

export type DeepSeekJsonOptions<T> = {
  task: string;
  instructions?: string;
  payload: unknown;
  example: T;
  temperature?: number;
  maxTokens?: number;
};

type DeepSeekProxyResponse = {
  content?: string;
  error?: string;
};

const cache = new Map<string, Promise<unknown>>();

const getDeepSeekProxyUrl = () => {
  const configured = (import.meta.env.VITE_DEEPSEEK_PROXY_URL as string | undefined)?.trim();
  return configured || "/api/deepseek/chat";
};

const stripCodeFence = (value: string) =>
  value
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

export async function askDeepSeekJson<T>({
  task,
  instructions,
  payload,
  example,
  temperature = 0.35,
  maxTokens = 3200
}: DeepSeekJsonOptions<T>): Promise<T> {
  if (isHostedSpace) throw new Error("Cloud AI is disabled for the private deployment.");
  const cacheKey = JSON.stringify({ task, instructions, payload, example, temperature, maxTokens });
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached as Promise<T>;
  }

  const request = fetch(getDeepSeekProxyUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [
        {
          role: "system",
          content:
            "你是 Love Space 的大模型 AI 引擎。请始终用简体中文输出，只返回合法 JSON，不要 Markdown，不要代码块。只能引用用户提供的数据 ID，不要编造不存在的事件、照片、信件或愿望。"
        },
        {
          role: "user",
          content: JSON.stringify({
            task,
            instructions:
              `${instructions ?? ""}\n必须返回 JSON 对象或数组，字段结构和 example 完全一致；数组可调整长度但字段名不能变。`,
            payload,
            example
          })
        }
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" }
    })
  })
    .then(async (response) => {
      const data = (await response.json().catch(() => ({}))) as DeepSeekProxyResponse;
      if (!response.ok) {
        throw new Error(data.error || `DeepSeek request failed: ${response.status}`);
      }
      const content = data.content;
      if (!content) {
        throw new Error("DeepSeek returned an empty response.");
      }
      return JSON.parse(stripCodeFence(content)) as T;
    })
    .finally(() => {
      window.setTimeout(() => cache.delete(cacheKey), 1000 * 60 * 5);
    });

  cache.set(cacheKey, request);
  return request;
}
