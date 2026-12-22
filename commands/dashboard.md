---
description: Open a live local project dashboard or generate a private offline snapshot
argument-hint: "[--serve|--snapshot]"
---

Use the session CLI path at the project root. With no arguments or --serve, run `node "<CLI>" dashboard --serve` as a background job and return its exact loopback URL and how to stop it. Reuse an existing live dashboard for this checkout in this session when available. It updates automatically while running. Mention Graph for dependencies and priority. A restarted server prints a new private URL.

For --snapshot run `node "<CLI>" dashboard` once and return the HTML path. Keep the token, project documents and local Git history private. Use #graph/CHANGE to open a plan directly, #git for recent commits and #queue for the queue. No implicit GitHub refresh.
