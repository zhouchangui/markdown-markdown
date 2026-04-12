# markdown-markdown

Local Markdown review and annotation CLI.

Point it at a single Markdown file or a directory of Markdown files, make annotations in the browser, then submit once you are done. The command exits and prints a JSON payload that can be handed to an AI system or another automation step.

## Install

```bash
npm install
```

## Build

```bash
npm run build
```

This produces:

- `dist/cli.js` for the command-line entrypoint
- `dist/index.js` for shared exports
- `dist/web/` for the browser UI

## Use

```bash
npx markdown-markdown ./docs
```

or

```bash
npx markdown-markdown ./docs/spec.md
```

The CLI will:

- discover Markdown files
- launch a local web session
- let you annotate headings, paragraphs, blockquotes, lists, tables, code blocks, images, and horizontal rules
- submit the annotations and close the browser
- print the final JSON result to stdout

## Output

The submitted JSON includes:

- `rootPath`
- `mode`
- `files`
- `annotations`
- `prompt`
- `submittedAt`

The `prompt` field is a ready-to-send Markdown summary of the requested changes.

## Development

- `npm run dev` runs the Vite UI in demo mode
- `npm run lint` runs TypeScript checks
- `npm test` runs the test suite

If the app cannot reach the local review service during development, it falls back to a built-in demo session so you can still work on the UI.
