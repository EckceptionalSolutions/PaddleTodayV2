# River hub content

Start with the catalog river ID used in `/rivers/by-river/<riverId>/`. Most hubs need no custom files.

* For a title, description, introduction, water-level note, trip options or FAQ answer, edit the river's entry in `content.ts`. Omit fields to use the page defaults. Use a count callback for copy that changes with the number of routes in the picker.
* Use `featuredTrips` only for a deliberately restricted picker. The picker retains catalog order. The landing sequence uses the order in the entry. A missing or duplicate featured trip fails the build.
* For richer content, create `trips/<riverId>.astro` after the picker or `context/<riverId>.astro` in the planning section. The page discovers both at build time and passes the selected group and guide as props. Use `GuidePanel` for the heading and a unique accessible ID. Reuse `GroupedTrips` for named sections (Crow Wing) or `FeaturedTrips` for landing sequences (Black Creek). Use `routePageHref` for links so consolidated routes resolve correctly.

Publication reviews, access-planning rules and scoring remain with their existing owners. Check them before changing the set of trips shown. Verify with `npx vitest run src/river-guides` and `npm run build:app`. Inspect the rendered hub, including picker, heading IDs, route links and FAQ structured data.
