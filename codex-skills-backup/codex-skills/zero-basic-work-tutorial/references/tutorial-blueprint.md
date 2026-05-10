# 0 基础工作应用型教程蓝图

Use this blueprint when creating a substantial tutorial for a user who needs to learn a topic from zero and apply it at work.

## Recommended Artifact Shape

For HTML learning pages, use 10-14 dense but readable sections:

1. Learning goal and how to study.
2. Why this topic exists in real work.
3. Life analogy and first mental model.
4. Core vocabulary translator.
5. End-to-end business or system scenario.
6. Visual map section with architecture, data flow, state flow, and troubleshooting diagrams.
7. Concept-by-concept deep explanation.
8. Work application workflow.
9. Risk and failure scenario library.
10. Test design and test case library.
11. Troubleshooting playbook.
12. Work templates or checklists.
13. Exercises with answer keys.
14. Source links and next learning path.

## Readability Requirements

- Use light, high-contrast blocks for templates, reports, checklists, and long Chinese examples.
- Avoid black/dark code blocks for prose-heavy learning content because they are harder to read.
- Reserve monospace/code styling for commands, keys, snippets, and structured examples.
- For HTML, make tables horizontally scrollable on mobile and use readable font sizes.
- Prefer inline SVG/CSS diagrams for local HTML learning pages so the user can open the file offline.
- Diagrams should include a title, a how-to-read note, a legend when useful, and a short "how this helps testing" explanation.

## Mandatory Visual Explanation Set

When the topic involves a workflow, system, middleware, or testing chain, add these diagrams unless the user explicitly wants plain text:

1. **Architecture map**
   - Show actors, client, gateway/BFF, service modules, upstream/downstream services, Redis/cache, DB, MQ, scheduler/compensation, logging/tracing, metrics, and BI/reporting where relevant.
   - Label each block with what it does and what a tester can verify there.
2. **Developer-perspective data flow or sequence**
   - Show sync request path, async event path, request parameters, response codes, DB writes, Redis reads/writes, MQ topic/tag, consumer, final user-visible state, and trace/log points.
   - Explicitly call out transaction boundaries, idempotency points, retry points, and eventual consistency delays.
3. **State machine**
   - Use for entities such as coupon, order, task, reward, message, cache entry, or test execution state.
   - Include invalid transitions to test against when they create business risk.
4. **Troubleshooting decision tree**
   - Start from user symptoms and branch to likely layers and evidence: UI response, API result, cache key, DB record, MQ lag, logs/traces, metrics, report tables.
5. **Test-design map**
   - Connect PRD rules to scenario classes: normal, boundary, exception, concurrency, consistency, performance, online rollout.
6. **Test-case derivation map**
   - Show how each case is derived: requirement sentence -> business rule -> affected layer -> possible failure -> business risk -> scenario class -> evidence -> final case.
   - Include at least one detailed worked example before presenting the full case table.

## Concept Explanation Template

For every important term, include:

| Field | Requirement |
| --- | --- |
| Term | Name in Chinese and English if useful |
| Life analogy | Concrete daily-life comparison |
| Plain explanation | No jargon first |
| Business example | Use a realistic e-commerce, testing, or work scenario |
| Failure mode | How it breaks |
| Business risk | User-visible symptom and company loss |
| Test focus | What to verify |
| Evidence | Logs, DB rows, Redis keys, MQ lag, metrics, traces, reports |

## Testing Tutorial Template

When the tutorial is for QA/testing, include:

- Requirement excerpt or PRD-like scenario.
- User journey.
- System/data flow from both QA and developer perspectives.
- Data lineage table:
  - user id/pin.
  - activity id.
  - coupon batch id or business object id.
  - request id/trace id.
  - Redis key.
  - DB final record.
  - MQ topic/tag/message id.
  - report/event id.
- Risk map by layer.
- Test-case derivation logic:
  - Extract PRD clauses.
  - Translate each clause into business rules.
  - Identify affected UI/API/DB/Redis/MQ/RPC/scheduler/report layers.
  - Enumerate normal, boundary, exception, concurrency, consistency, and rollout scenarios.
  - Prioritize by business risk such as money loss, wrong audience, duplicate reward, report pollution, or availability impact.
  - Define expected evidence before writing steps.
- Scope judgment table:
  - UI/function.
  - API.
  - DB.
  - Redis/cache.
  - MQ/events.
  - RPC/downstream.
  - Scheduler/compensation.
  - Performance.
  - Observability/data reports.
- Test cases with:
  - Priority.
  - Scenario.
  - Preconditions.
  - Steps.
  - Expected result.
  - Verification method.
  - Related middleware.
  - Business risk.
  - Automation potential.
  - Why this case exists.

## Middleware Tutorial Requirements

For Redis/cache topics, cover when relevant:

- Cache vs DB.
- Key, value, TTL, namespace/key naming.
- Data structures.
- Hot key.
- Cache penetration.
- Cache breakdown.
- Cache avalanche.
- Dirty cache.
- Atomic operation.
- Distributed lock.
- Consistency and reconciliation.
- Pressure testing and monitoring signals.

For MQ/event topics, cover when relevant:

- Producer, consumer, topic, queue, message, tag.
- Consumer group, offset, lag.
- Async processing, peak shaving, decoupling.
- Ordered messages.
- Delayed messages.
- Retry.
- Dead-letter queue.
- Idempotency.
- Compensation tasks.
- Duplicate, lost, delayed, and out-of-order messages.
- Backlog recovery and alerting.

## Work Application Sections

Always add practical sections:

- "拿到需求怎么问": review questions.
- "怎么判断要不要测这一层": decision table.
- "坏用例 -> 好用例": at least 2 rewrites for testing topics.
- "线上问题怎么排查": step-by-step playbook.
- "我在日报/缺陷/报告里怎么写": example wording.

## Exercise Design

Include at least 5 exercises:

1. Identify terms in a realistic requirement.
2. Draw the system or data chain.
3. Decide test scope.
4. Write high-quality test cases.
5. Troubleshoot a production-like symptom.

Include reference answers. For very beginner users, make the answers explicit rather than hint-only.

## Verification Checklist

Before completion, verify:

- The artifact has source links.
- It contains beginner explanation before jargon.
- It contains real work scenarios.
- It contains failure/risk examples.
- It contains test cases and troubleshooting.
- It contains visual diagrams that are deep enough to show where data is read, written, cached, published, consumed, and reconciled.
- It contains exercises and answers.
- It can be read/rendered on desktop and mobile if HTML.
