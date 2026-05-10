# Realworld Learning Workshop Blueprint

## Source Selection

Use sources in this order:

1. Official documentation.
2. Official or mature GitHub repositories.
3. Vendor tutorials with runnable examples.
4. High-quality Chinese tutorials or PDFs when the user prefers Chinese.

For each source, capture why it is used. Avoid link dumps without learning order or practice tasks.

## HTML Artifact Blueprint

Recommended structure:

1. First screen: learning goal, what the artifact contains, and a practical map.
2. Correction/positioning: what shallow tutorials miss.
3. Open-source project map: project, what to learn, business flow, practice target.
4. Business scenarios: real-world use cases and risk points.
5. Concept-to-practice mapping: terms to scripts, files, commands, metrics.
6. Labs: runnable or adaptable scripts/commands.
7. Troubleshooting: symptom, likely cause, evidence, next validation.
8. Report/checklist: template fields and quality bar.
9. Review questions: at least 12 for substantial topics, with answers.
10. Assignments: at least 3 levels when appropriate.
11. Source links.

## Pressure Testing Example Pattern

For pressure/performance testing learning artifacts, include:

- Open-source cases such as Google Online Boutique, Spring PetClinic REST, eShopOnWeb, or other relevant projects.
- Business flows: browse, search, cart, checkout, payment, async notification, cache, database.
- Workload model: fixed VU versus arrival-rate model.
- Metrics: QPS/TPS, p90/p95/p99, error rate, business failure rate, CPU, DB, Redis, MQ, RPC.
- Scripts: k6, JMeter, or Locust depending on user context.
- Data strategy: account pool, token handling, product IDs, cleanup, idempotency, business assertions.
- Report conclusion examples that support launch decisions.

## Review Question Types

Mix question types:

- Concept distinction: "负载测试和压力测试有什么区别?"
- Metric interpretation: "为什么不能只看平均响应时间?"
- Scenario design: "如何从 DAU 推导峰值 QPS?"
- Data correctness: "下单成功后还要验证什么?"
- Bottleneck analysis: "p95 高但错误率低，优先排查什么?"
- Tool practice: "什么时候用 constant-arrival-rate?"
- Report judgment: "什么样的压测结论能支持上线?"

## Verification Checklist

For HTML:

- Open in browser or Playwright.
- Check desktop viewport.
- Check mobile viewport.
- Verify no console errors.
- Verify no horizontal overflow.
- Verify tabs, calculators, accordions, copy buttons, or checklist interactions if present.
- Capture screenshots when useful.

For Excel:

- Open or inspect workbook with a spreadsheet library.
- Confirm sheet names and required columns.
- Confirm links are present and valid-looking.
- Confirm learning order and practice tasks are filled.
