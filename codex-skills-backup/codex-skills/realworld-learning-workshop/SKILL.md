---
name: realworld-learning-workshop
description: "Create practical learning artifacts for tutorial, intro, learning path, 怎么学, 详细介绍, 0基础, testing education, performance/pressure testing, automation testing, or similar learning requests. Use when the user wants an explanation but prefers a concrete artifact: HTML learning site or Excel resource table. Always avoid basic-only tutorials; include real internet business scenarios or open-source project cases, practice tasks, review questions, and verification."
---

# Realworld Learning Workshop

## Overview

Use this skill to turn a learning request into a reusable artifact instead of a plain chat answer. Default to Chinese, practical examples, and testing-development depth.

## Output Decision

Choose the artifact without asking unless the user specified one:

- Use an HTML learning site when the topic needs a coherent tutorial, workflow, diagrams, scripts, labs, review questions, or assignments.
- Use an Excel resource table when the topic is mainly resource discovery, tutorial links, books, courses, docs, or reference collection.
- If both are useful, make the HTML site primary and include a curated links section; offer Excel only as a follow-up.

## Mandatory Workflow

1. Read global memory first if the workspace instructs it.
2. Identify the closest domain skill(s), such as testing, debugging, webapp testing, performance testing, or project onboarding.
3. Search the web when current links, open-source projects, docs, or tutorials are needed. Prefer official docs, official GitHub repos, and mature open-source examples.
4. Build around real business scenarios or open-source projects, not toy-only examples.
5. Include beginner-friendly explanations, but make the artifact useful for actual work.
6. Add practice tasks, review questions, and answer keys.
7. Verify the artifact opens and renders. For HTML, check desktop and mobile viewports plus core interactions. For Excel, verify worksheets, columns, links, and row counts.
8. Return the local artifact path and a short learning sequence.

## HTML Learning Site Requirements

Include these sections unless the user asks for a narrower artifact:

- Learning goal and audience level.
- Why the topic matters in real work.
- Core concepts and vocabulary.
- Real internet business scenarios.
- Open-source project case map with links.
- End-to-end workflow.
- Practical scripts, commands, or implementation examples.
- Analysis and troubleshooting playbook.
- Report/template/checklist where relevant.
- Review questions with expandable or separated answer keys.
- Practice assignments from easy to advanced.
- Source links and provenance.

For frontend quality:

- Build a usable learning surface as the first screen, not a marketing landing page.
- Keep layout dense enough for learning but readable.
- Avoid horizontal overflow on mobile.
- Use code blocks, tables, tabs, calculators, checklists, or accordions when they improve learning.

## Excel Resource Table Requirements

Create `.xlsx` with practical columns:

- Topic
- Level
- Resource title
- URL
- Source type
- Language
- Why it matters
- Recommended learning order
- Practice task
- Notes

Prefer Chinese resources when the user asks in Chinese or global memory indicates Chinese preference, but keep official English docs when they are authoritative.

## Depth Bar

Do not stop at definitions. A good artifact must help the user answer:

- What real business problem does this solve?
- Which open-source project or real system can I practice on?
- What exact workflow should I follow?
- What data, environment, commands, and scripts do I need?
- What metrics or outputs prove success?
- What can go wrong, and how do I diagnose it?
- Can I answer review questions and finish a practice assignment?

## Testing Topic Bias

For testing-related topics, explicitly cover when to test:

- Function/API
- Database
- Redis/cache
- MQ/event pipelines
- RPC/microservice calls
- Scheduled jobs
- Performance/load/stress
- Data correctness and observability

Also explain when not to over-test a layer.

## Reference

For detailed artifact structure, source selection, and pressure-testing examples, read `references/workshop-blueprint.md` when creating or upgrading a substantial learning artifact.
