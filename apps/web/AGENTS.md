<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## This project: Hindi + English

- Every visible text goes through `t('English text', { slot: value })`: `getT()` from `@/lib/i18n/server` in server components and actions, `useT()` from `@/lib/i18n/client` in client components. The English text is the key; add its Hindi to `src/lib/i18n/hi.ts` (same `{slots}`; `tests/sprint-06/i18n.unit.test.ts` checks they match). A missing key shows in English.
- Translate labels from constant maps at the point of use (`t(ROLE_LABEL[role])`), and server errors where shown (`t(state.error)`).
- The language is the `lang` cookie. Server components read it, so under `cacheComponents` they must sit inside `<Suspense>` with `<WithLocale>` around client parts (see `app/dashboard/layout.tsx`).
