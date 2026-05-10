---
name: zero-basic-work-tutorial
description: Create deep, work-ready, zero-basic learning artifacts for users who say they are 0基础/小白/完全不会, ask for 超级详细/从0到1/能应用到工作, complain a tutorial is too short/not intuitive, or ask for 架构图/数据流转图/全链路图/开发视角. Use for testing education, business testing, middleware such as Redis/MQ/DB/RPC, pressure testing, automation testing, API testing, observability, or any technical topic that must be taught from first principles, visualized clearly, and connected to real work scenarios.
---

# Zero Basic Work Tutorial

## Overview

Use this skill to produce substantial beginner-friendly tutorials that can be applied at work, not short conceptual overviews. Default to Chinese unless the user asks otherwise.

## Default Output

- Create a reusable artifact by default, usually an HTML learning page for coherent tutorials.
- Use Markdown only when the user explicitly asks for Markdown or wants a lighter document.
- Use Excel only when the request is mainly a resource list or learning roadmap.
- Place outputs under the user workspace `outputs` directory unless the user specifies a path.

## Mandatory Depth Bar

Never stop at definitions. Every important concept must include:

1. Life analogy.
2. Plain-language explanation.
3. Real business or engineering scenario.
4. What can go wrong.
5. Business risk if it goes wrong.
6. What a tester should verify.
7. How to troubleshoot or observe evidence.

If the user says "0基础", "一无所知", "超级详细", "能应用到工作", or says the previous tutorial was too short, err on the side of a long artifact with repeated examples and exercises.

## Mandatory Visual Layer

When the user asks for a tutorial, especially if they say it is not intuitive enough, include diagrams by default:

- High-level architecture map: actors, client, gateway/BFF, services, middleware, databases, reports, monitoring.
- Data-flow or sequence diagram: request parameters, sync calls, async messages, writes, reads, and user-visible result.
- State machine when the topic has lifecycle states, such as coupon, order, task, MQ message, cache entry, or test execution state.
- Troubleshooting decision tree: user symptom -> suspected layer -> evidence to check -> likely root cause.
- Test-design map: PRD rule -> affected layer -> risk -> scenario type -> case evidence.
- Test-case derivation map: requirement sentence -> business rule -> affected data/system layer -> failure mode -> risk level -> scenario class -> expected evidence -> final case. Do not only list cases; explain why each case exists.

For testing/business tutorials, explain diagrams from both QA and developer perspectives. The developer perspective must name likely data identifiers, such as user id/pin, activity id, coupon batch id, coupon record id, order id, trace id, cache key, DB record, MQ topic/tag, and metrics/log fields. Mark unknown internal details as "模拟字段/电商通用做法" instead of inventing proprietary implementation.

## Workflow

1. Ground in the user's current topic and artifact history.
   - Reuse an existing artifact only if the user asks to extend it.
   - Otherwise create a clean standalone tutorial.
2. Search authoritative sources when the topic has current tools, libraries, standards, or official docs.
   - Prefer official docs, mature open-source docs, and reputable vendor docs.
   - Include source links in the artifact.
3. Build the tutorial using the work-ready structure in `references/tutorial-blueprint.md`.
   - Load the blueprint when creating or upgrading a substantial tutorial.
4. Include a realistic work scenario.
   - For testing topics, use a PRD-like scenario, system chain, data flow, risk map, and concrete test cases.
   - For middleware topics, map the technology to user-visible symptoms and business loss.
   - If useful, add SVG/CSS diagrams directly into HTML so the artifact works offline without external rendering libraries.
5. Include practice.
   - Add exercises from easy to advanced.
   - Add answer keys or reference solutions.
   - Include "bad example -> good example" rewrites when the user is learning how to write work artifacts.
6. Verify before claiming completion.
   - For HTML: check UTF-8 content, required keywords/sections, and render desktop/mobile screenshots with Playwright when available.
   - For Markdown: check UTF-8 content and required section headings/keywords.
   - For spreadsheets: verify workbook sheets, headers, links, and row counts.

## Testing Topic Bias

For any testing-related tutorial, explicitly explain when to test and when not to over-test:

- UI/function behavior.
- API contracts.
- DB final-state and reconciliation.
- Redis/cache behavior.
- MQ/event pipelines.
- RPC/microservice dependencies.
- Scheduled jobs and compensation.
- Performance/load/stress.
- Observability: metrics, logs, traces, alerts, reports.

Each layer should be tied to a concrete business risk, such as wrong price, over-issued coupons, duplicate rewards, delayed arrival, inventory inconsistency, user mis-blocking, report pollution, or system instability.

## Quality Checklist

Before final response, ensure the artifact has:

- A beginner mental model before terminology.
- A terminology translation table.
- At least one realistic end-to-end business chain.
- Architecture/data-flow/state/troubleshooting/test-design diagrams when the topic involves a system chain or the user asks for intuitive learning.
- Developer-perspective data lineage: identifiers, read/write points, sync/async boundaries, final-state storage, and observable evidence.
- Scenario-risk-test mapping.
- Test-case derivation logic before the final case table: show how cases are produced from PRD clauses, business rules, risk levels, data paths, and state changes.
- Concrete test cases with preconditions, steps, expected results, and verification evidence.
- Troubleshooting playbook.
- Exercises with answers.
- Source links.
- A suggested learning order.
- Light, high-contrast template/code blocks for long Chinese prose. Avoid dark code blocks for work templates, reports, or tutorial text unless the user explicitly requests a dark theme.

If any item is missing, add it before finalizing.
