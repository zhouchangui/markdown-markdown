# Markdown E2E Fixture

This file is intentionally large and varied so you can exercise the full review flow:
headings, paragraphs, blockquotes, nested lists, tables, code fences, Mermaid diagrams,
task lists, links, inline code, and an inline image.

It is designed to be opened as either a single file or as part of a directory scan.
If the browser preview, annotation UI, submit button, and terminal JSON output all work
against this file, the core e2e path is healthy.

---

## 1. Executive Summary

The purpose of this document is to give the application a realistic amount of content
to render, scroll, and annotate. It is not just a tiny smoke test. It includes multiple
sections with different Markdown constructs so you can verify that the renderer keeps
its structure stable while you move through the page.

> A good e2e fixture should feel like a real document, not a synthetic fragment.
> That makes layout issues, scroll bugs, and selection edge cases much easier to spot.

### Goals

- Verify that headings can be discovered and annotated.
- Verify that paragraphs preserve line wrapping and spacing.
- Verify that blockquotes render with visual distinction.
- Verify that lists and nested lists remain readable.
- Verify that tables stay aligned at a larger width.
- Verify that code fences and inline code are handled consistently.
- Verify that the submit flow closes the browser session and returns JSON.

### Non-goals

1. This is not a regression test for file watching.
2. This is not a benchmark for rendering performance.
3. This is not intended to cover image uploading.
4. This is not a replacement for browser automation coverage.

---

## 2. Product Context

The application opens local Markdown files, renders them in a browser, and lets the
user make structured review notes before submitting the result. The output is meant to
be consumed by another AI system or a downstream automation step, so the content should
be clear, stable, and easy to diff.

When you review this file, pay attention to:

- whether long headings stay visible while scrolling
- whether the sidebar can keep up with many sections
- whether paragraph hover and annotation affordances remain obvious
- whether the submit action is easy to find after a long reading pass

The document deliberately repeats some patterns so that you can verify consistency.
Repeated structure is useful because subtle bugs often show up only after the third or
fourth similar block, not on the first one.

### Inline references

The project name is `markdown-markdown`.
The expected CLI entrypoint is `npx markdown-markdown ./fixtures/e2e-large.md`.
The expected output is a JSON payload that includes the selected file, annotations,
and the generated prompt text.

---

## 3. User Journey

1. Start the CLI with the sample file.
2. Wait for the local web server to start.
3. Open the browser session that the tool launches automatically.
4. Read through the document from top to bottom.
5. Add annotations to a few different block types.
6. Scroll back up and verify that the annotations remain intact.
7. Submit the review.
8. Confirm that the browser closes and the terminal prints JSON.

### Example checkpoints

- The first section should be visible without broken layout.
- The table should not overflow the viewport.
- The code blocks should preserve indentation.
- The Mermaid block should render as a diagram or as a readable fallback.
- The inline image should appear without breaking the flow of text.

### A slightly longer explanation

This journey deliberately mixes reading, scrolling, clicking, and submitting. If a bug
exists in the session lifecycle, it often shows up at the boundary between those steps:
the browser may stay open after submit, the service may not terminate, or the output may
be incomplete. This sample gives you enough surface area to catch those problems.

---

## 4. Implementation Notes

The review tool should be able to deal with text that looks a little like real project
documentation. That means:

- short bullets
- long paragraphs
- nested bullets
- numbered lists
- tables
- code blocks
- images
- separators

### TypeScript example

```ts
type ReviewRecord = {
  filePath: string;
  blockType: "heading" | "paragraph" | "blockquote" | "list" | "table" | "code" | "image";
  note: string;
};

function summarize(records: ReviewRecord[]): string {
  return records
    .map((record) => `${record.blockType}:${record.filePath} -> ${record.note}`)
    .join("\n");
}
```

### Shell example

```bash
npx markdown-markdown ./fixtures/e2e-large.md
```

### JSON example

```json
{
  "mode": "file",
  "submitted": true,
  "items": [
    {
      "id": "heading-1",
      "type": "heading",
      "status": "annotated"
    },
    {
      "id": "paragraph-2",
      "type": "paragraph",
      "status": "annotated"
    }
  ]
}
```

---

## 5. Data Table

| Section | Block Type | Why It Matters | Suggested Annotation |
| --- | --- | --- | --- |
| Executive Summary | Heading | High-level structure should stay readable | Mark the title and the summary block |
| Goals | List | Bullets should keep indentation and spacing | Mark one bullet and one nested item |
| Product Context | Paragraph | Long text should wrap cleanly | Mark the second paragraph |
| User Journey | Numbered list | Ordered steps should stay aligned | Mark step 4 or step 5 |
| Implementation Notes | Code | Fixed-width content should preserve spacing | Mark the TypeScript snippet |
| Data Table | Table | Table cells should not collapse | Mark a row and a column header |
| Diagram | Mermaid | Diagram blocks should render or fallback gracefully | Mark the diagram container |
| Appendix | Mixed content | Larger docs tend to reveal scroll bugs | Mark a paragraph near the end |

The table above is intentionally dense enough to force wrapping on narrower screens.
That makes it a useful target for responsive behavior and line-height checks.

---

## 6. Mermaid Diagram

```mermaid
flowchart LR
  A[Open file or directory] --> B[Start local server]
  B --> C[Render Markdown in browser]
  C --> D[Add annotations]
  D --> E[Submit review]
  E --> F[Close browser]
  F --> G[Print JSON to stdout]
```

The diagram is simple but it exercises a dedicated rendering path. If the diagram
fails to render, the fallback should still keep the surrounding Markdown readable.

---

## 7. Checklist

- [x] The CLI accepts a single Markdown file.
- [x] The browser opens automatically.
- [x] The Markdown content renders in a structured way.
- [ ] The annotations are submitted successfully.
- [ ] The browser closes after submit.
- [ ] The terminal returns the JSON payload.
- [ ] The JSON payload can be passed to another AI workflow.

### Nested checklist

- [ ] First-level item A
  - [x] Sub-item A1
  - [ ] Sub-item A2
- [x] First-level item B
  - [x] Sub-item B1
  - [x] Sub-item B2
- [ ] First-level item C
  - [ ] Sub-item C1
  - [ ] Sub-item C2

---

## 8. Inline Image

The following image is a tiny embedded PNG so the fixture can exercise image handling
without depending on an external network request:

![Transparent pixel](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO3Z6RkAAAAASUVORK5CYII=)

The image is intentionally small, but it is enough to verify that image blocks appear
in the document flow and do not break the layout around them.

---

## 9. Long-form Notes

The rest of this document is intentionally verbose. The goal is to create enough scroll
depth that you can verify sticky behavior, section navigation, and annotation persistence
while moving through a substantial amount of content.

When you use the tool against a large file, consider annotating at least one item from
each major block type:

- one heading
- one paragraph
- one list item
- one table row
- one code block
- one diagram block
- one image block

That gives you confidence that the review data model can carry multiple content types
through the submit step without losing the block identity or the chosen note.

The file also includes mixed formatting inside the same section so you can check how the
viewer handles inline code like `npm run build`, links like [GitHub](https://github.com),
and text that spans several lines to simulate a realistic README or design note.

### Why this matters

If the UI only works on short documents, it can give a false sense of correctness.
Longer documents reveal more issues:

- the scroll position might jump after opening a block editor
- hover controls might overlap each other
- the sidebar might fall out of sync with the current selection
- the submit button might be pushed below the fold
- the final JSON might miss one of the later annotations

The safest way to catch those issues is to run an end-to-end pass on a file like this.

### Additional prose

The same paragraph can be repeated in slightly different wording to add volume without
making the content meaningless. That is useful because the UI needs enough material to
exercise scrolling, wrapping, selection, and annotation. It also makes it easier to see
whether the app continues to behave correctly after a few minutes of interaction rather
than just in the first 10 seconds.

The sample remains intentionally human-readable. Even though it is large, it should still
feel like a document a person might actually inspect. That balance matters when you are
testing an AI-assisted review workflow, because the document is both input and interface.

---

## 10. Appendix

### Appendix A

The application should preserve the structure of each block while the user is reviewing
it. The important thing is not just that the text renders, but that the relationships
between blocks remain stable enough for the annotation model to reference them later.

### Appendix B

The final JSON output should be predictable and include enough metadata for a second
system to understand what the user reviewed. If that payload changes shape, the downstream
consumer will need to be updated as well.

### Appendix C

This last section exists mainly to increase the document length a little more and make
sure the file is long enough to stress scrolling and navigation.

1. Read the document.
2. Annotate several block types.
3. Submit the review.
4. Verify that the browser closes.
5. Confirm that the JSON output is correct.

### Appendix D

The document ends here, but the review should still feel complete because the structure
above has already covered the major Markdown features that the app currently supports.

