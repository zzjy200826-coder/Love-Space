---
name: figure-first-academic-ppt
description: >-
  Create or repair publication-style scientific PowerPoint decks from a task
  brief, paper list, existing deck, and optional PPT template. Use when Codex
  needs to research a biology, biomedical, or scientific topic, select
  literature-backed figures, turn them into a slide storyline, build an
  editable `.pptx`, then run a dedicated typography and layout polish pass with
  preview-based validation. Trigger on requests like "make my final research
  PPT", "paper to polished slides", "figure-first academic deck", "fix this
  scientific deck's typography", "use this template to build a professional
  seminar presentation", "学术PPT终稿", "论文图优先PPT", or "PPT排版终修".
---

# Figure-First Academic PPT

## Overview

Use this skill for the stricter, final-quality version of scientific PPT work.
It is meant for cases where a generic research deck is not enough and the
output needs to feel like a real deliverable: source-backed, template-aware,
figure-led, editable, and visually polished.

Prefer this skill over broader research-presentation workflows when at least
one of the following is true:

- the user cares about final PPT quality, not only content coverage
- the user provides a `.pptx` template and expects it to be respected
- the user wants paper figures to appear in the deck as evidence
- the user already has a deck and wants a typography or layout rescue pass
- the user is dissatisfied with "all one template", "too much text", or
  "not academic enough"

## Best Inputs

This skill works best with any combination of:

- task requirement or topic brief
- course or seminar name
- audience and duration
- PPT or PPTX template path
- paper PDFs, DOI, PMID, PubMed links, or paper titles
- an existing `.pptx` path if the deck already exists
- must-cover sections, figures, or grading rubric

If some inputs are missing, make the smallest reasonable assumptions and keep
going.

## Modes

Choose one mode early:

- `fresh-build`: no usable deck exists yet
- `polish-existing`: a deck already exists and needs a final pass

If the user gives an existing `.pptx`, default to `polish-existing` unless they
explicitly ask for a full rebuild.

## Workflow

### 1. Normalize The Presentation Contract

Restate the task in presentation terms:

- topic
- talk type: journal club, seminar, course report, defense, progress report
- target audience
- duration
- language
- template constraints
- scoring rubric or must-win criteria

If the user provides a PPT template, preserve it unless asked otherwise.

### 2. Build The Evidence Layer Before Writing Slides

Do not jump straight into deck design.

Collect the evidence that should anchor the talk:

- recent review papers for field framing
- high-signal primary papers for core evidence
- benchmark or comparison papers when the talk makes evaluative claims
- user-provided experiments or results when available

Every major slide claim should map to one of:

- a paper
- a specific figure or panel
- user-provided data
- a clearly marked synthesis inference

### 3. Build A Figure Evidence Map

This workflow is figure-first, not summary-first.

For each anchor paper, identify candidate visuals:

- overview schematics
- benchmark or comparison panels
- core result figures
- mechanism or workflow figures

For each selected figure, record:

- paper title
- DOI, PMID, or source pointer
- figure number or panel
- which slide claim it supports
- whether to insert directly, crop, simplify, or redraw

Default rule:

- prefer real paper figures when they carry the evidence
- use custom explanatory diagrams only to connect, simplify, or compare
- do not replace strong evidence with decorative filler

### 4. Turn The Evidence Into A Talk Story

Organize the deck as an argument, not a literature dump.

Default talk arc:

1. why the topic matters
2. what question or disagreement exists
3. what mechanism or concept the audience must understand
4. what the key evidence shows
5. what the results mean
6. what action, decision rule, or conclusion follows

Use varied slide archetypes instead of repeating one layout:

- editorial cover
- roadmap
- thesis slide
- figure commentary slide
- side-by-side comparison
- dark synthesis slide
- decision workflow
- closing takeaways
- appendix with references or Q&A

### 5. Build The First Editable PPT

Use these skills together:

- `PowerPoint` for the actual editable `.pptx`
- `scientific-slides` for scientific talk structure and visual emphasis
- `data-storytelling` when the narrative needs clearer takeaways

Hard rules for the first deck:

- keep all important text editable
- respect the user template when one is provided
- do not turn the deck into screenshot pages
- keep one main point per slide
- prefer shorter, presenter-led slide text over paragraph slides

### 6. Run A Dedicated Typography And Layout Polish Pass

This is the step that turns a good draft into a final deck.

Use these skills as complementary guidance:

- `elite-powerpoint-designer`
- `presentation-design`
- `scientific-slides`
- `scientific-visualization`

During the polish pass:

- unify the font system
- sharpen title, body, label, and caption hierarchy
- tighten spacing and alignment
- remove timid or default-looking layouts
- enlarge or reframe dense literature figures
- shorten or split crowded text blocks
- make synthesis slides look intentional, not recycled

Read [references/quality-gate.md](references/quality-gate.md) during this step.

### 7. Validate With Previews Before Handoff

Do not hand off the deck immediately after editing.

Render slide previews and inspect:

- cover
- 2-3 representative evidence slides
- any slide with dense figures
- any dark-background synthesis slide
- closing slide
- appendix or Q&A slide

Fix and rerender if you see:

- clipping
- overlap
- weak hierarchy
- awkward wrapping
- unreadable figure labels
- captions too small to feel intentional
- repeated page patterns that flatten the deck

### 8. Deliver A Final Presentation Package

Unless the user asks for a narrower scope, deliver:

- final `.pptx`
- speaker notes or a speech script
- figure provenance map
- concise source list

If the request is only a polish pass, keep the response lighter and focus on the
updated deck.

## Default Quality Bar

The deck is not ready unless it feels:

- academically credible
- visually intentional
- source-backed
- readable from a distance
- consistent in typography
- varied in layout
- validated by actual preview inspection

## Red Flags

Treat these as failures, not style differences:

- every slide uses the same structure
- paper figures are present but too small to matter
- the deck is mostly text summary with little evidence
- title font and body font hierarchy feel muddled
- captions look like accidental leftovers
- a "synthesis" slide still reads like a bullet dump
- appendix text is denser than the audience can realistically parse
- the deck only looks acceptable in edit view, not in slide preview

## Output Contract

For fresh builds:

- brief summary of assumptions
- final PPTX
- talk track or notes
- source / figure map

For polish-only requests:

- what was repaired
- final PPTX

## Example Requests

- "学术PPT终稿，这是题目、评分标准和模板，帮我直接做成 final deck。"
- "论文图优先PPT，给你 paper list 和模板，做一个 seminar talk。"
- "PPT排版终修，把我现有这份科研汇报改到能交付。"
- "Use this template and these papers to make a figure-first journal club deck."

## Complements

Use these skills when relevant:

- `bio-research-presentation` for the broader research-presentation workflow
- `analyzing-research-papers` for deep reading of anchor papers
- `doc` for a cleaner talk manuscript
- `html-ppt` only when the user explicitly wants a web or HTML deck
