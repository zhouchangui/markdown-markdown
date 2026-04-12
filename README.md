# markdown-markdown

Local Markdown review and annotation CLI.

Point it at a single Markdown file or a directory of Markdown files, make annotations in the browser, then submit once you are done. The command exits and prints a JSON payload that can be handed to an AI system or another automation step.

## Companion Skill

If you want agent instructions for using this CLI, install the separate [`markdown-markdown-skill`](https://github.com/zhouchangui/markdown-markdown-skill) repository. This package stays focused on the CLI and browser runtime.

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

## Release

Releases are handled by GitHub Actions. Push a tag that starts with `v` such as `v0.1.1`, and the workflow will build and publish the package to npm.

The first npm-side trusted publishing setup may need to be completed once, after which future releases stay fully automated through Actions.

## Use

```bash
npx markdown-markdown ./docs
```

or

```bash
npx markdown-markdown ./docs/spec.md
```

To open the session in the system default browser instead of the compact app-style window, use:

```bash
npx markdown-markdown --browser system ./docs/spec.md
```

To force a Cloudflare public URL and fail fast when `cloudflared` is missing:

```bash
npx markdown-markdown --cloudflare ./docs/spec.md
```

To force localhost only, even if `cloudflared` is installed:

```bash
npx markdown-markdown --no-cloudflare ./docs/spec.md
```

To write the final review JSON and a lightweight lifecycle status file for agents to poll:

```bash
npx markdown-markdown --output ./out/review.json --status-file ./out/review.status.json ./docs/spec.md
```

The CLI will:

- discover Markdown files
- launch a local web session
- use a public Cloudflare tunnel when `cloudflared` is installed, unless you pass `--no-cloudflare`
- fail fast with a clear install message when you pass `--cloudflare` but `cloudflared` is missing
- let you annotate headings, paragraphs, blockquotes, lists, tables, code blocks, images, and horizontal rules
- submit the annotations and close the browser
- print the final JSON result to stdout
- optionally write the final JSON to `--output`
- optionally write running/completed/failed status snapshots to `--status-file`

## Output

The submitted JSON includes:

- `rootPath`
- `mode`
- `files`
- `annotations`
- `prompt`
- `submittedAt`

The `prompt` field is a ready-to-send Markdown summary of the requested changes, grouped by file with short anchor text and line ranges so an AI can locate the target block without extra token cost.

If you use `--status-file`, the agent-friendly lifecycle file will move through:

- `running`
- `completed`
- `failed`

That file is the simplest way to know when an asynchronous caller should consider the review finished.

## Development

- `npm run dev` runs the Vite UI in demo mode
- `npm run lint` runs TypeScript checks
- `npm test` runs the test suite

If the app cannot reach the local review service during development, it falls back to a built-in demo session so you can still work on the UI.
