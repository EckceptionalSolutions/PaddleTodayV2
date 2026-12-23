# PaddleToday partner desk

This is an operator-only application for a trusted single-user workstation. No public network listener, inbox access, mail transport, or automatic delivery is included. Approval records a version of a draft in the local database. Do not treat an approved record as a send instruction.

## Run from the repository root

Use Node 24, npm ci and a local Playwright Chromium installation. The Node SQLite API is experimental. Keep the checkout and browser installation available to the scheduled user.

```sh
npx playwright install chromium
node --test scripts/partners/checks.mjs
node --import tsx scripts/partners/desk.mjs refresh
node scripts/partners/desk.mjs serve
```

Open the generated **Open Partners.html** in a browser on the same computer. The launcher contains a private access key for 127.0.0.1 on port 47831. Keep the launcher, screenshots, notes, source log, database and any backups private. Stop the server and remove the key and launcher before restarting to rotate access. Back up the directory with the processes stopped, including any journal files.

The default data directory is PaddleToday/Partners under LOCALAPPDATA or the user home. Override with PARTNER_DIR. Set PARTNER_LOG to the absolute path of the private Markdown log when working in a separate checkout. It defaults to .local/operations/outreach/contact-log.md. Start a new log with a Contacts table and an Interaction history heading. The table columns are organization, channel, context, confirmed send count, last send, last reply and next action. Imports are read-only. The legacy notes are matched by organization keyword for the original four partners. Check the source for ambiguous or new entries.

A daily scheduled task can run refresh under the same user. It scans the checked-out Florida and Texas catalog, tests the public cards at mobile width, takes screenshots, checks public operator pages and looks for other providers in Texas Parks and Wildlife trail listings. It makes public GET requests only. Refresh the checkout when the catalog changes. Page checks and contact suggestions can be incomplete. Verify them against the operator’s own site. An unavailable source, missing route, duplicate recipient, previous send or stale card blocks approval. Directories provide research leads only. Add verified provider-to-route links to the reviewed catalog before creating a pitch for a directory lead.

## Partner email standard

Start with Jeff’s recreational paddler introduction. Tailor the next paragraph to something verified on the partner’s site. Lead with a conditions-only preview, followed by the free widget and optional score, one feedback question and Jeff’s linked signature. Keep the selected tagged preview with `&score=0` on its own line directly below a short descriptive link label.

Run `node scripts/partners/email.mjs` with the desk open to build the unsent emails for review. Use these .eml files for email. Copying plain text is for forms or text-only clients. Every email includes a small dated image of the actual route card linked to the same preview, with a separate text link and a plain-text alternative. The image travels inside the message. No external image host is needed.

Each run creates a new private Drafts subfolder. Only unblocked drafts awaiting review are included. Check the final image, date, warnings, addressee and links before approval. Re-export and review if the copy or conditions change. An export does not approve or send anything.

## Review

- Use a published business address with a source unless it is explicitly inactive. Proof of inbox monitoring is unnecessary. Do not guess addresses or use another organization’s contact.
- Include the selected preview URL or ask whether the recipient wants a preview. Choose **Conditions only** on the tagged preview to copy the same URL with `&score=0` appended. In either case test the actual partner card, both layouts and its destination links. A mismatched preview link still blocks approval.

- Select a partner, inspect the launch and takeout, and compare the preview with the operator's trip details. Check prior contacts, discrepancies, season, current gauge and public mailbox. Record evidence and next steps. Revalidate every 30 days. Refresh cards daily.
- Select a different trip to regenerate the draft and clear its route verification. The Embed tab provides a partner-specific snippet. The preview is excluded from partner attribution.
- Save edits before approving. Review decisions are versioned. An edit or changed route invalidates the approval. Do not contact is a persistent lock. Keep any later communications and opt-outs in the source log.
- Optionally add leads.json in the private data directory with an array of objects containing tag, name, state, url and directory (research note). An optional private research.json file keyed by stable tag seeds new records with verified fields and custom drafts on their first catalog import. Keep both files outside source control.

To roll back, stop the local process and disable its scheduler entries. Retain the private database for contact history. This tool has no public application routes or scoring dependencies.

## Route qualification

Open **Route qualification** to browse the entire card inventory independently of the outreach queue. Filter by result, itinerary match or unresolved category. Opening a trip here leaves the pitch selection and draft intact. For each review record a reviewer, specific findings, HTTPS evidence and a next step. All data and history stay in the private SQLite file.

- Compare the actual advertised service, named public launch and takeout, direction, stops and practical trip timing. Accept reasonable mileage agreement between credible sources and explain parking or carry offsets when the same landing is established. Keep a hold if the offset could lead to the wrong bank, restricted land or an unsafe approach. Near means unresolved differences on a likely match. Partial covers a leg of a longer service. Unverified means the operator or pair is unclear. Mismatch indicates conflicting service or endpoints.
- A conservative scoring reference can pass without a scientific paddling minimum. Document how the gauge relates to this reach, why the model is conservative, and how the card communicates its limitations. Do not pass conflicting safety guidance, a misleading score, or a reference that cannot support this stretch.
- Assess route accuracy (pins, geometry, distance and duration), access and logistics (including permissions, seasonal changes and pickups), safety and difficulty (including portages and closures), scoring (gauge location, units, threshold provenance and limitations), source quality (accessible citations supporting the claims) and product (both widths, links, displayed score, freshness and gauge). Compare public route sources against primary references. A reachable URL alone cannot establish a pass.
- Use Customer fit for a public route introduction only when current evidence from the listed source establishes why the route helps this organization’s paddlers. Document that connection and recheck both public endpoints, distance and timing. Never imply the operator runs an unverified trip. Use Exact for claims about an operator itinerary.
- Both choices require six passes and passing daily checks. Use Review for missing evidence and Fail for a demonstrated issue. Customer fit allows unresolved commercial boarding, pickup, operating limits or season only where omitted from the pitch and immaterial to public access, safety, scoring and relevance. Failures, missing reviews and overnight requirements still block. Verify the organization is operating and use seasonal dates to time outreach. A low numeric score is acceptable. Qualification never approves a draft.
- Refresh scans the checked-out catalog. A changed route, trip detail, gauge or service invalidates its prior review when imported. Reviews expire after 30 days. External page content still needs human rechecking. Retain old findings for comparison and save a new review after verification. Recheck contact history, season and the selected itinerary separately before any outreach.
