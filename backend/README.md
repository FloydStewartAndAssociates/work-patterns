# Shared quiz rooms

Both static sites use this one SQLite Durable Object Worker. Keep friends.js and friends.css identical across the sites.

## Local check

From this folder run `npx wrangler@4.177.0 dev --local --port 8792 --ip 127.0.0.1` and then `node check.mjs` in another terminal. Serve each site over HTTP at 127.0.0.1 on separate ports. Local invite links only work on the same machine. Use separate browser profiles to test multiple players.

## Before publishing the sites

1. Confirm the target Cloudflare account is on Workers Free. Stop if a paid upgrade is requested. Free quotas are shared across both quizzes and other Workers on that account. See [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).
2. Deploy from this folder with `npx wrangler@4.177.0 deploy` after signing in to that account. Only the GitHub Pages origin in worker.js is allowed on the remote Worker. Update it if hosting changes.
3. Put the resulting HTTPS Worker URL ending in /rooms in the rooms-api meta tag in both index.html files. An empty tag disables remote rooms. Never put credentials in static files.
4. Verify a new invite in two separate browser sessions per quiz, including sharing, updating, removing and leaving. Check that solo mode still works if quota is exhausted.

Rooms use random bearer links. Everyone with a link can read the results. Sharing is optional. Only a nickname and a known result label are published. The owner key stays in session storage in the publishing tab and is sent to the Worker for ownership checks. Remove before leaving if desired. Closing the tab can lose edit access. Rooms expire after 24 hours. Results are self-reported, with 20 shared entries per room. The open board refreshes every six seconds while visible.
