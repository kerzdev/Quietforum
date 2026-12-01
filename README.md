# QuietForum

https://quietforum-e8hyrai6.manus.space/

QuietForum is a pseudonymous discussion forum built with React, Express, tRPC, Drizzle, and the managed MySQL database. The web experience is phone-first responsive and touch-friendly; the API is organized so a dedicated mobile client can be added later. Visitors can browse and create an account with a username and password; new registrations receive ordinary member access, and only the existing site-owner administrator can use moderator tools. Members can write, reply, vote, save posts, and use their private profile and inbox. The moderator dashboard includes privacy-conscious account activity totals without third-party analytics.

- `pnpm dev`: development server; honors `PORT` (default 3000).
- `pnpm build` / `pnpm start`: build and serve `dist/index.js` and `dist/public/`.
- `pnpm db:migrate`: apply checked-in migrations. `pnpm db:push`: generate and apply new schema changes.
- `pnpm check` / `pnpm test`: types and application tests.

Public registration is open. New accounts are assigned the `user` role server-side; signup never grants administrator or moderator privileges. Login and one-time recovery work for non-banned accounts. Server-side `adminProcedure` authorization keeps moderation and aggregate usage metrics restricted to the existing administrator. Existing deleted accounts and content were not restored. Account activity counts reflect authenticated server requests and are throttled to one update per minute; they are not guaranteed live-presence counts.

The top menu includes About Us and a Source link. Set `SOURCE_REPO_URL` in `client/src/components/ForumShell.tsx` to the confirmed public GitHub repository URL when available.

`server/_core/publicConfig.ts` exposes only named public runtime values. Private keys stay server-side. The platform serves managed `/manus-storage/` assets; the application does not register a second proxy.

Platform configuration is readable and editable through `webdev.config`. Default settings are initial values, not enforced constraints. The agent may modify the files, commands and configuration or follow the flexible guide for another stack.
