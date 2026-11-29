import type { CoupleContent } from "./content";
import { aiEngine, type AiResultKind } from "./aiEngine";

export type AiEvalSample = {
  id: string;
  query: string;
  mustIncludeKind?: AiResultKind;
  mustIncludeText: string[];
  minConfidence: number;
};

export type AiEvalResult = AiEvalSample & {
  passed: boolean;
  topTitle: string;
  confidence: number;
  reason: string;
};

export const aiEvalSamples: AiEvalSample[] = [
  {
    id: "miss-search",
    query: "最近一次我们互相想念是什么时候？",
    mustIncludeText: ["想", "信", "日常"],
    minConfidence: 0.35
  },
  {
    id: "meal-search",
    query: "找一次和吃饭有关的旅行",
    mustIncludeText: ["吃", "饭", "火锅"],
    minConfidence: 0.35
  },
  {
    id: "chengdu-search",
    query: "我们在成都有哪些记忆？",
    mustIncludeKind: "route",
    mustIncludeText: ["成都"],
    minConfidence: 0.45
  },
  {
    id: "anniversary-search",
    query: "纪念日有什么可以准备？",
    mustIncludeKind: "plan",
    mustIncludeText: ["纪念", "生日", "周年"],
    minConfidence: 0.35
  }
];

export const runAiEngineEvals = async (content: CoupleContent): Promise<AiEvalResult[]> =>
  Promise.all(aiEvalSamples.map(async (sample) => {
    const result = await aiEngine.search(sample.query, content);
    const haystack = result.results
      .slice(0, 5)
      .map((item) => `${item.channel} ${item.title} ${item.body} ${item.meta} ${item.reason}`)
      .join(" ");
    const includesText = sample.mustIncludeText.some((text) => haystack.includes(text));
    const includesKind = sample.mustIncludeKind
      ? result.results.some((item) => item.kind === sample.mustIncludeKind)
      : true;
    const passed = includesText && includesKind && result.confidence >= sample.minConfidence;
    return {
      ...sample,
      passed,
      topTitle: result.results[0]?.title ?? "无结果",
      confidence: result.confidence,
      reason: passed ? "命中固定样例" : "需要调整关键词、权重或示例内容"
    };
  }));

export const summarizeAiEngineEvals = async (content: CoupleContent) => {
  const results = await runAiEngineEvals(content);
  const passed = results.filter((result) => result.passed).length;
  return {
    passed,
    total: results.length,
    ok: passed === results.length,
    results
  };
};
