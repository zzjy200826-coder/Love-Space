---
name: knowledge-ramp-up
description: >-
  Use when the user wants to get up to speed on a new technology fast by
  combining concept learning with project understanding. Trigger on requests
  like "新知识快速上手", "learn this tech and this repo", "先学概念再学项目",
  "help me ramp up on this stack", "give me the basics and then explain the
  codebase", or "turn this unfamiliar project into a learning path". Prefer
  this skill when the user needs both foundational understanding and practical
  project context, not just a standalone tutorial or a codebase walkthrough.
---

# Knowledge Ramp Up

## Overview

Use this skill to shorten the path from "I don't know this yet" to "I can work with this confidently." It combines concept learning from `self-learning` with project-level explanation from `codebase-to-course`, then ties the two together into a practical onboarding path.

## Best Inputs

This skill works best with any combination of:

- A concept, library, framework, or stack name
- A repo path or code folder
- A GitHub repository URL
- A learning goal such as debugging, feature work, test writing, or architecture understanding
- The user's current level if they want the explanation more beginner-friendly or more advanced

If the user provides only one kind of input, still continue:

- concept only: build the conceptual quickstart first
- repo only: explain the project first, then fill the biggest concept gaps
- concept + repo: run the full flow

## Default Workflow

### 1. Normalize The Learning Goal

Restate the request in practical terms:

- What is unfamiliar
- What the user needs to do with it
- Whether the priority is concept learning, project onboarding, or both

Default goal if missing:

- "Understand the basics well enough to read the code, explain the architecture, and start making changes safely."

### 2. Learn The Concept Layer First When Needed

If the user names a technology, framework, tool, or domain concept:

- Use `self-learning` to build a concise, source-backed understanding of the topic
- Prefer official docs and official repositories
- Extract:
  - what it is
  - why it exists
  - core vocabulary
  - the minimum mental model
  - common patterns
  - common mistakes

Do not turn this into a long lecture. The goal is to build just enough structure to make the project readable.

### 3. Learn The Project Layer

If the user provides a repo path, local folder, or GitHub URL:

- Use `codebase-to-course` to explain how the codebase works
- Focus on:
  - what the project does
  - the main user or system flow
  - key modules and their responsibilities
  - where configuration, data flow, and side effects live
  - what a newcomer should read first

If the repo contains unfamiliar technologies, use the concept layer selectively to fill only the most important gaps.

### 4. Build A Concept-To-Code Map

This is the most important step.

Connect abstract concepts to concrete code:

- terminology -> files or modules
- runtime flow -> entry points and handoff points
- architecture ideas -> actual implementation locations
- common beginner confusions -> where they show up in this repo

The output should help the user say:

- "I know what this term means in general"
- "I know where it appears in this project"
- "I know what file to open next"

### 5. Turn It Into A Practical Onboarding Path

End with an actionable path instead of just explanation.

Default onboarding sequence:

1. learn the 5-10 terms that matter most
2. read the top-level architecture or entry-point files
3. trace one real user or system flow
4. inspect one representative module in detail
5. try one small safe change or analysis task

If the user is a test engineer, bias toward:

- where the tests live
- how the app is verified
- where state and contracts can fail
- what to inspect before writing new tests

## Output Contract

Unless the user asks for something narrower, return results in this order:

### Quickstart Summary

- what the technology or project is
- why it matters
- what the user should understand first

### Core Concepts

- short glossary
- minimum mental model
- common pitfalls

### Project Map

- key files or modules
- entry points
- main flows
- where to start reading

### Concept To Code Mapping

| Concept | What It Means | Where It Appears In This Project | Why It Matters |
| --- | --- | --- | --- |

### 30-Minute Ramp-Up Plan

- what to read first
- what to ignore for now
- one practical next task

### Optional Deliverables

When a codebase is provided, include or link the generated course artifact from `codebase-to-course` if it was created.

## Quality Bar

The output is good only if:

- it reduces confusion rather than adding more vocabulary
- it connects theory to actual files and flows
- it helps a newcomer know where to start
- it leaves the user able to take one concrete next step

## Complements

Use related skills as complements when they help:

- `self-learning` for official-docs-first concept learning
- `codebase-to-course` for project explanation artifacts
- `debugging-strategies` when the real goal is understanding a failure while learning
- `python-testing-patterns` or `e2e-testing-patterns` when the user is ramping up specifically to write tests

## Example Requests

- "新知识快速上手：先讲 React Query，再带我看这个项目怎么用它。"
- "Use this repo and teach me the basics I need before I modify it."
- "先学 Playwright 基础，再解释这个 E2E 项目。"
- "I know nothing about this stack. Help me ramp up using the docs and the codebase."
