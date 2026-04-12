# Agent Guide

This repository is a Vite + React + TypeScript package that ships a Markdown review CLI plus a local browser UI.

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

## Environment

- Set `GEMINI_API_KEY` in `.env.local` before running features that depend on Gemini.
- The browser UI falls back to a demo session in Vite dev mode if the local review server is unavailable.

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
