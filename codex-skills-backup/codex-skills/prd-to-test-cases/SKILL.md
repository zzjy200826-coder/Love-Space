---
name: prd-to-test-cases
description: >-
  Use when the user wants to turn a PRD, feature spec, story, acceptance
  criteria, or requirement notes into a QA-ready package: scope summary,
  assumptions, risk analysis, test strategy, test points, manual cases, and
  starter automation drafts. Trigger on requests like "turn this PRD into test
  cases", "write a test strategy", "generate regression cases", "from PRD to
  pytest tests", "from PRD to Playwright tests", "generate test points from
  requirements", or "split requirements into test cases". Prefer this skill for
  requirement-to-test design work, not for debugging existing failures.
---

# PRD To Test Cases

## Overview

Use this skill to turn product requirements into a test-development workflow that is immediately useful to QA and test engineers. The goal is not only to list happy-path cases, but to produce a risk-based coverage plan, concrete test cases, and a clear path to `pytest` or Playwright implementation.

## When To Use

Use this skill when the input is one of:

- A PRD or feature spec
- User stories or acceptance criteria
- Requirement notes from product, design, or engineering
- A change request that needs test impact analysis

Do not use this skill as the primary workflow when the job is:

- Debugging a failing test run
- Fixing flaky tests without new requirement input
- Reviewing UI polish without test-design work

## Default Workflow

Follow this sequence unless the user explicitly asks for a narrower output.

### 1. Normalize the Requirement

Extract and restate:

- Goal of the feature
- Target user or role
- Main user journey
- Preconditions and dependencies
- Acceptance criteria
- Non-goals or explicit exclusions

If key details are missing, ask only the smallest blocking question set. Otherwise proceed and label assumptions clearly.

### 2. Build a Risk View First

Before writing cases, identify where failures would hurt most.

Always scan for:

- Critical business flow failures
- Data integrity risks
- Permission and role issues
- State transition errors
- Boundary and empty-state behavior
- Negative paths and invalid input handling
- Backward compatibility or migration risk
- Monitoring, logging, or audit gaps
- Security and privacy implications when relevant

Use simple priorities:

- `P0`: production-blocking, money-impacting, security-sensitive, or irreversible damage
- `P1`: core functional path or major user workflow
- `P2`: secondary flow, UX fallback, or lower-risk scenario

### 3. Produce a Coverage Map

Group coverage by journey or capability, not by random case order.

Minimum coverage categories:

- Happy path
- Alternate path
- Negative path
- Boundary and edge cases
- Permissions and roles
- Data and state consistency
- Observability or supportability checks
- Regression-sensitive areas

When relevant, add:

- API contract checks
- Cross-browser or compatibility checks
- Performance or reliability checks
- Recovery, rollback, retry, or idempotency checks

### 4. Write Test Cases In A Stable Format

Prefer compact, execution-ready cases over verbose prose.

Use this table shape whenever the user asks for cases:

| ID | Priority | Level | Scenario | Preconditions | Steps | Expected Result | Automation |
| --- | --- | --- | --- | --- | --- | --- | --- |

Guidelines:

- `Level` should be one of `unit`, `component`, `API`, `integration`, `E2E`, or `manual`
- Keep `Steps` short and observable
- Keep `Expected Result` specific and testable
- Mark `Automation` as `yes`, `no`, or `candidate`
- If a case is manual-only, explain why briefly

### 5. Route Cases To The Right Automation Layer

Do not force every case into E2E.

Use this routing by default:

- `pytest` for API, service, data, business-rule, and integration checks
- Playwright for user-visible end-to-end flows, page transitions, and browser behavior
- Existing project conventions first if the repo already uses another framework

Automation guidance should answer:

- What should be automated now
- What can stay manual for now
- What data or fixtures are needed
- What mocks, stubs, or environment setup are required

### 6. Draft Code Only After The Design Is Coherent

If the user asks for starter code, produce:

- `pytest` skeletons for API or backend-focused cases
- Playwright skeletons for UI or journey-focused cases

Before drafting code, look for existing conventions in the repo such as:

- `playwright.config.*`
- `pytest.ini`
- `conftest.py`
- existing `tests/` structure
- package or dependency files showing the current test stack

Mirror the repo style before introducing new structure.

## Output Contract

Unless the user asks for something smaller, return results in this order:

### Requirement Summary

- What is being built
- Who it is for
- What success means

### Assumptions And Open Questions

- Explicit assumptions
- Missing details that may change test design

### Risk-Based Test Strategy

- Main risks
- Priority focus
- Recommended test layers

### Coverage Map

- Capability or journey to coverage category mapping

### Test Case Draft

- Table of execution-ready cases

### Automation Plan

- `pytest` candidates
- Playwright candidates
- Manual-only checks
- Recommended next implementation step

## Quality Bar

The output is good only if:

- It covers more than the happy path
- It distinguishes business risk from implementation detail
- It makes assumptions visible
- It separates what to test from how to automate it
- Another engineer could start implementation without redoing the analysis

## Example Requests

- "Use this PRD to generate a test strategy and regression cases."
- "Turn these acceptance criteria into API and E2E test candidates."
- "From this feature spec, give me P0/P1 test points and starter pytest cases."
- "Split this requirement into Playwright and pytest automation candidates."

## Notes

If related skills are available, use them as complements rather than replacements:

- `prd-development` for improving poor requirement inputs
- `testing-strategy` for broader planning
- `e2e-testing-patterns` for stable browser-case design
- `python-testing-patterns` for `pytest` structure
- `playwright` or `webapp-testing` when moving from case design to executable browser automation
