# AGENTS.md

Working agreement for this repository, for every contributor, human or AI.

## What this is

Internal tools for Allfit One: scripts and small apps the team runs for itself.
Nothing here ships to users, holds user data or runs in production.

Allfit One is a fitness ecosystem with two public products, **Allfit Space** (for
people who train) and **Allfit Studio** (for coaches, gyms and studios), and one
internal product, Allfit Backoffice. Product and architecture decisions live in
`allfitone-docs`; the UI library lives in `allfitone-design-system`.

## Layout

```text
tools/<name>/   one self-contained tool: package.json, README, commands, tests
packages/       code that two or more tools share
```

- A tool is named for what it makes or does, in one English word (`images`, `video`).
  Where its output goes, a network or a store, is a format or a command inside it.
- A tool never imports from another tool. If two tools need the same code, move it
  to `packages/`; if the uses only look alike, duplicate it and say so in the commit.
- Do not create a package for a single consumer.
- A new tool brings its own `README.md` saying what it does and how to run it, and
  a row in the root README.
- Tools must not touch production systems. A tool that ever needs to (a database,
  a provider API) is a decision for a human first, and reads only.

## Conventions

- Source, comments, commit messages and documentation in English. Content the tool
  produces is in whatever language its author wrote.
- TypeScript, strict. No `any`; narrow `unknown`. Never widen a type or weaken a
  check to silence an error.
- Scripts run on Node's own TypeScript support (`node file.ts`): no enums, no
  parameter properties, and `.ts` extensions in imports.
- Python is used only to run models that have no equal in Node (transcription,
  matting). A tool keeps those scripts in its own `python/` folder and runs them in
  the one environment of `packages/models`. Everything else is TypeScript.
- File header docblocks explain what a module is for and why it is shaped that way.
  Other comments are two lines at most and say what the code cannot.
- Design system packages are pinned to an exact published version. Do not link this
  repository to the design system workspace, and do not redraw brand marks, tokens
  or icons here.
- Do not add a dependency without saying what it does and why what is already here
  is not enough.
- Conventional Commits in English, scoped by tool: `feat(images): add quote template`.

## Brand rules for anything a tool outputs

- The brand is **Allfit One**, never "Allfit" on its own and never "AllfitOne".
  Product names are Allfit Space, Allfit Studio and Allfit Pro.
- Allfit Backoffice never appears in public material.
- No hedging copy ("próximamente", "coming soon", "más adelante"): say what the
  products do and leave out what is not built.
- Never invent figures, testimonials, certifications or prices.

## Design work

Any visual work in this repository (a template, a layout, a tone, the look of a
tool's own interface) uses the `frontend-design` skill, every time. Check the real
rendered output at every size it will be used; compiling is not verification.

## Verification

```bash
npm run typecheck
npm test
npm run check
```

For `tools/images`, also run `npm run images render` and look at the images when a
template, a style or a mockup changes.

For `tools/video`, also run `npm run video snapshot <video>` and look at the frames
in every format when a scene, a move, the theme or the stage's styles change. A change
in `packages/brand-kit` is checked in both tools.

Report honestly: if a check fails, say so and show the output. Do not bypass hooks
or checks.

## Git

Commit and push only when asked. Stage only the files that belong to the change.
`out/` folders, screenshots and logs are local output and are not committed. Footage,
music, models and renders live in the studio folder outside the repository, never here.
