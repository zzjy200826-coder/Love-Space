---
name: analyzing-research-papers
description: >-
  Use when the user wants to dissect one or more scientific papers into a
  presentation-ready summary: research question, background, methods, datasets,
  main results, limitations, novelty, comparison points, and speaking notes.
  Trigger on requests like "analyze this paper", "journal club summary",
  "extract the story from this biology paper", "turn this PDF into presentation
  notes", or "compare these papers for a talk". Prefer this skill for
  structured paper reading and journal-club style synthesis, especially in
  biology, medicine, and adjacent scientific domains.
---

# Analyzing Research Papers

## Overview

Use this skill to turn papers into something a presenter can actually use, not just a generic abstract summary. The output should help with journal club, lab meeting, thesis progress report, literature scan, or the evidence layer of a scientific slide deck.

## When To Use

Use this skill when the input is one or more of:

- PDF papers
- DOI, PMID, PubMed links, or paper titles
- Abstracts or screenshots of a paper
- A request to compare several related papers

Do not use this as the main workflow when the user wants:

- A full field-level literature review across many sources
- A final polished PowerPoint deck
- A complete grant or manuscript draft

In those cases, use this skill as one step inside a larger workflow.

## Default Workflow

### 1. Normalize The Presentation Context

First determine the minimum context needed:

- Talk type: journal club, lab meeting, conference, defense, class report
- Audience depth: specialist, mixed, or beginner-friendly
- User goal: explain, critique, compare, or reuse for slides

If the user does not specify these, proceed with a default assumption of a lab-meeting or journal-club audience and state that assumption.

### 2. Build A Paper Card Before Interpreting

For each paper, extract a stable paper card:

- Title
- Authors
- Year
- Journal or venue
- DOI, PMID, or source link when available
- Domain or subfield

Do this before discussing claims so the output remains traceable.

### 3. Read The Paper Through A Presenter Lens

Extract the pieces a presenter usually needs:

- What problem the paper is trying to solve
- Why that problem matters biologically or clinically
- What hypothesis or research question is being tested
- What model, samples, datasets, or organisms were used
- What methods or assays matter most
- What the headline results are
- What figures or tables are most worth explaining
- What the authors claim is novel
- What the real limitations are

Avoid repeating every section of the paper. Focus on what changes the interpretation of the work.

### 4. Separate Claims From Evidence

For every important conclusion, pair it with supporting evidence:

- Result or conclusion
- Which experiment, figure, or table supports it
- Whether the support looks strong, partial, or weak

If the paper overclaims relative to the data, say so clearly and calmly.

### 5. Add Critical Reading, Not Just Summary

Always check for:

- Sample size or dataset limitations
- Missing controls
- Confounding variables
- Overfitting or statistical weakness
- Generalizability limits
- Causal vs correlational overreach
- Reproducibility concerns
- Whether the method is actually better than the baseline it claims

If the paper is biology-focused, also look for:

- Species or cell-line transferability limits
- Pathway interpretation risk
- Biomarker over-interpretation
- Wet-lab validation gaps

### 6. Convert The Reading Into Presentation Material

Unless the user asks for something narrower, produce:

- A plain-language summary
- A presenter summary
- A "what to say on the slide" version
- Suggested slide titles for this paper
- Likely audience questions and concise answers

When the user provides multiple papers, add:

- Similarities
- Key differences
- Which paper is strongest
- Which paper is best to anchor the talk

## Output Contract

Return results in this order unless the user asks for a smaller output:

### Citation Card

- Stable citation details
- Link identifiers when available

### Paper In Plain Language

- 3-6 sentences explaining the paper simply

### Scientific Summary

- Problem
- Approach
- Main findings
- Interpretation

### Evidence Map

| Claim | Supporting Evidence | Strength | Notes |
| --- | --- | --- | --- |

### Critical Appraisal

- Strengths
- Weaknesses
- Risks or caveats
- Open questions

### Presentation Pack

- 3-6 candidate slide titles
- 5-10 talking points
- likely Q&A prompts

## Quality Bar

The output is good only if:

- It is traceable to actual paper content
- It distinguishes author claims from the evidence
- It helps a human explain the paper aloud
- It surfaces limitations instead of hiding them
- It makes comparison easy when multiple papers are involved

## Complements

Use related skills as complements when they fit:

- `literature-review` for broader field scans
- `pubmed-database` for precise PubMed search and PMIDs
- `research-paper-writer` when moving from reading to drafting
- `bio-research-presentation` when the final goal is a deck plus speech

## Example Requests

- "Use this PDF to prepare a journal club summary."
- "Analyze this biology paper and tell me what matters for a lab meeting."
- "Compare these three papers and suggest which one should anchor my report."
- "Turn this paper into slide-ready talking points and likely audience questions."
