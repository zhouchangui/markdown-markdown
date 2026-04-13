# Agent Guide

This repository is a Vite + React + TypeScript package that ships a Markdown review CLI plus a local browser UI.

For agent-facing usage guidance, use the separate [`markdown-markdown-skill`](https://github.com/zhouchangui/markdown-markdown-skill) repository. Keep this repo focused on the CLI, local web service, and browser experience.

## Project Layout

- `src/App.tsx` is the browser application shell.
- `src/main.tsx` mounts the React app.
- `src/cli.ts` is the Node CLI entrypoint.
- `src/server/` contains the local HTTP runtime and browser launcher.
- `src/components/` contains UI building blocks such as the sidebar, markdown viewer, inline annotation form, hoverable blocks, and Mermaid rendering.
- `src/lib/` contains shared helpers.
- `src/index.ts` exports reusable package APIs.
- `src/index.css` defines the global styling layer.

## Setup And Run

- Install dependencies with `npm install`.
- Start local development with `npm run dev`.
- Build production assets with `npm run build`.
- Run TypeScript checks with `npm run lint`.
- Run the test suite with `npm test`.
- Publish releases through GitHub Actions on `v*` tags; avoid local `npm publish` except for bootstrap or debugging.

## Async Review CLI

- Prefer the async commands for agent workflows: `markdown-markdown review create`, `review wait`, `review refresh`, and `review close`.
- `review create` starts the single active review session and opens the browser.
- `review wait` is the source of truth for user intent. It returns either `finish_review`, `continue_review`, or an `abandoned` result.
- If `review wait` returns `continue_review`, edit the files in the current workspace context, then run `review refresh` to start the next round.
- If `review wait` returns `abandoned`, stop and ask the user whether to continue without review or start a fresh review session.
- The browser UI stays readable during `awaiting_refresh`, but annotation edits are intentionally locked until the next round is ready.

## Release Workflow

- Treat `main` as the source of truth.
- Make sure `npm run lint`, `npm test`, and `npm run build` pass before tagging a release.
- Bump the package version with `npm version patch`, `npm version minor`, or `npm version major` as appropriate.
- Let `npm version` create the release commit and `vX.Y.Z` tag, or create the tag explicitly if you need more control.
- Push the release commit and tag together with `git push origin main --tags`.
- The GitHub Actions workflow `Publish npm package` runs on `v*` tags and publishes with npm trusted publishing via OIDC.
- Do not reintroduce `NPM_TOKEN` or token-based publish steps unless we intentionally fall back from trusted publishing.
- If the publish job fails, check that the package version matches the tag, the workflow file name still matches the npm trusted publisher configuration, and the repository URL in `package.json` still points at this repo.
- Use `workflow_dispatch` only for a manual rerun or debugging; the normal release path is tag push.

## Environment

- Set `GEMINI_API_KEY` in `.env.local` before running features that depend on Gemini.
- The browser UI falls back to a demo session in Vite dev mode if the local review server is unavailable.
- If `cloudflared` is present, the CLI opens the review session through a public tunnel; otherwise it uses `localhost`.
- Use `--cloudflare` to require a tunnel, `--no-cloudflare` to force localhost, `--output <file>` to persist the final JSON, and `--status-file <file>` to emit agent-friendly lifecycle updates.
- Use `--browser system` if you want the review session to open in the system default browser instead of the compact app-style window.

## Working Rules

- Prefer small, focused edits that fit the existing component structure.
- Reuse existing utilities and components before introducing new abstractions.
- Keep TypeScript types aligned with UI changes.
- Preserve the markdown rendering and annotation flow unless the task explicitly asks to change it.
- Avoid adding dependencies unless they are clearly required.

## Verification

- For UI or TypeScript changes, run `npm run lint`.
- For broader changes, also run `npm run build`.
- For runtime changes, also run `npm test`.
