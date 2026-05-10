---
name: bio-research-presentation
description: >-
  Use when the user wants to turn a biology or biomedical research topic,
  requirement, paper list, experiment summary, or project brief into a
  professional presentation package: literature scan, source-backed storyline,
  editable PowerPoint deck aligned to a provided template, and a polished speech
  script or speaker notes. Trigger on requests like "make a biology research
  PPT", "journal club slides", "given this template and topic, research and
  build the deck", "prepare a scientific presentation and speech", or "turn
  these papers into a professional talk". Prefer this skill when the final goal
  is an actual deliverable deck and talk track, not just a paper summary.
---

# Bio Research Presentation

## Overview

Use this skill when the user wants a full scientific presentation workflow, not a one-off summary. The expected result is a professional, source-backed deck that fits the user's presentation scenario and template, plus a speech draft that can actually be delivered.

This workflow is figure-first, not summary-first. For biology and biomedical talks, literature figures, benchmark panels, mechanism schematics, and source-backed visuals should be part of the default deliverable whenever they materially support the scientific argument.

## Best Inputs

This skill works best when the user gives any combination of:

- The task requirement or report brief
- A PPT or PPTX template path
- Paper PDFs, titles, DOI, PMID, or PubMed links
- A topic statement or experiment summary
- Audience and duration
- Must-cover sections or figures

If some of these are missing, ask only the smallest blocking questions. Otherwise make explicit assumptions and continue.

## Default Workflow

### 1. Normalize The Brief

First restate the job in presentation terms:

- Topic
- Scenario: journal club, lab meeting, progress report, seminar, defense, proposal
- Target audience
- Duration
- Language
- Template path or style constraints
- Required sections

If the user provides a PPT template, treat template preservation as a hard requirement unless told otherwise.

### 2. Build The Evidence Layer First

Do not jump straight into slide writing. Gather the evidence that should anchor the talk.

Use the available skills in this order when relevant:

- `literature-review` for field background and core source discovery
- `pubmed-database` for precise PubMed terms, PMID lookups, and search refinement
- `analyzing-research-papers` for deep reading of anchor papers
- `tooluniverse-systems-biology` when the topic involves genes, proteins, pathways, omics, or systems-biology interpretation

Prioritize:

- Recent review papers for background
- High-signal primary papers for key evidence
- Landmark papers when the field context matters

Every major slide claim should be traceable to a source or to user-provided data.

### 2.5. Build A Figure Evidence Set

Do not stop at text evidence. Build a second layer for slide-ready visuals.

For each anchor paper, identify candidate figures such as:

- A field-overview schematic or mechanism diagram
- A benchmark, comparison, or summary panel
- A key experiment or result figure
- A method or workflow figure when it materially improves understanding

Default rule:

- Prefer literature figures when they carry the actual evidence
- Use self-made explanatory diagrams only to connect ideas, simplify complexity, or compare multiple papers
- Do not replace primary evidence with generic decorative diagrams when the paper itself has a stronger figure

For each selected figure, record:

- Paper title
- Figure number or panel
- What claim it supports
- Whether it should be inserted directly, cropped, simplified, or redrawn more clearly

If the user provides PDFs, extract or crop figures from the PDFs locally first.
If the papers are only referenced by title, DOI, or PMID, fetch enough source context to identify the key figures before final slide writing.

When direct reproduction would be unreadable in a presentation:

- crop to the relevant panel
- enlarge the central signal
- simplify labels in a cleaner redraw
- keep the original source attribution visible in the deck or notes

### 3. Build A Scientific Storyline

Organize the material into a talk, not a bibliography dump.

Preferred story arc:

1. Why this topic matters
2. What gap, problem, or question exists
3. What the relevant biology or mechanism is
4. What the key evidence says
5. How to interpret the results
6. What the limitations and next steps are

When the user gives multiple papers, choose one of these modes:

- `field overview`: broad synthesis of a topic
- `journal club`: deep dive on one anchor paper with contextual comparisons
- `comparison`: side-by-side analysis of several papers
- `project report`: connect literature to the user's own experiment or task

### 4. Map Content To A Slide Plan

Before generating the deck, create a slide-by-slide plan.

The plan should include:

- Slide number
- Slide title
- One-sentence purpose
- Key evidence or figure source
- What the presenter should say

Also tag each slide as one of:

- `literature-figure`
- `comparison-visual`
- `explanatory-diagram`
- `text-light synthesis`

Default deck sizes:

- 8-12 slides for short updates
- 12-18 slides for a journal club or standard seminar
- 18-25 slides for longer research talks

Keep slides idea-dense but not text-dense. Prefer one main point per slide.

For biology and biomedical presentations, avoid decks that are mostly text synthesis. A strong default is that a substantial portion of content slides should contain source-backed visuals from the literature or from user-provided data.

### 5. Adapt To The User's PPT Template

If the user provides a PPT or PPTX template:

- Preserve theme, fonts, master layout, and overall structure
- Reuse existing title, section, and content layouts when possible
- Match the visual hierarchy already present in the template
- Insert literature figures in a way that still respects the template rather than turning the deck into screenshot pages

If no template is provided:

- Use `scientific-slides` for visual presentation guidance
- Use `data-storytelling` to sharpen narrative and figure placement
- Use the `PowerPoint` skill to create an editable `.pptx`
- Use `html-ppt` when the user wants a polished HTML deck, presenter mode, or a web-deliverable presentation

### 6. Produce The Final Deliverables

Unless the user asks for a narrower scope, create:

- A concise research brief
- A validated slide outline
- An editable PowerPoint deck
- Speaker notes or a full speech script
- A source list with citations or links
- Optional Q&A prep if the talk is high stakes

For the speaking layer, choose the right depth:

- `speaker notes` for experienced presenters
- `full script` for formal talks or first-pass rehearsal

For the slide layer, distinguish clearly between:

- evidence slides that should show real paper figures
- synthesis slides that compare or interpret multiple papers
- transition slides that simplify the story for fluency

### 7. Verify Professional Quality Before Handoff

Before treating the work as done, check:

- The deck matches the user template
- Claims are source-backed
- Slide flow is coherent
- No slide is overcrowded
- Terminology is consistent
- The script aligns with slide order and timing
- Key biology claims are supported by literature figures, not only paraphrased text
- Figures are readable at presentation scale; if not, crop or simplify them before handoff
- Figure provenance is recorded so the user knows which paper and figure each visual came from

## Output Contract

Return results in this order unless the user asks for a smaller output:

### Presentation Brief

- Audience
- Duration
- Goal
- Assumptions

### Research And Evidence Summary

- Background sources
- Anchor papers
- Key biological insights
- Limitations or contested areas
- Candidate figures and what each one proves

### Slide Plan

| Slide | Title | Purpose | Evidence / Source | Notes |
| --- | --- | --- | --- | --- |

### Deck Delivery

- PPTX path or deck status
- Template handling notes

### Talk Track

- Speaker notes or full speech

### Source Map

- References used
- Citation or link pointers
- Figure provenance map: paper -> figure/panel -> slide

## Quality Bar

The output is good only if:

- It reads like a real scientific talk, not a generic AI summary
- It preserves the user's template when one is provided
- It is explicit about assumptions and source confidence
- It helps the user both show and say the right things
- Another presenter could rehearse from the deck and notes without rebuilding the story
- It uses the literature visually, not only verbally
- It does not rely only on dense text or generic diagrams when source figures would make the case better

## Example Requests

- "Use this biology topic and this PPT template to make a professional seminar deck and speech."
- "Turn these papers into a journal club presentation with speaker notes."
- "Given this project brief, build a biomedical research report deck in Chinese."
- "I will give you a task requirement and PPT template. Research it and make the slides plus my script."

## Complements

Use related skills when they materially improve the result:

- `scientific-slides` for research-presentation design guidance
- `PowerPoint` for editable `.pptx` generation and updates
- `html-ppt` for high-design HTML presentations with presenter mode
- `doc` for polished speech manuscripts
- `data-storytelling` for narrative framing and data emphasis
- `analyzing-research-papers` for deep paper extraction
