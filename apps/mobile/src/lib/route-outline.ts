// Older servers and persisted queries can still supply a withdrawn trace.
// Keep facility markers, but suppress both the trace and straight-line substitutes.
const notices = new Map([
  ['milwaukee-river-thiensville-badger-meter', 'Do not follow the old outline near Thiensville Dam. Confirm the launch below the dam before entering the water.'],
  ['penobscot-river-lincoln-howland', 'Route outline withdrawn. Verify the mandatory West Enfield Dam portage and re-entry before launching.'],
  ['cahaba-river-old-overton-highway-280', 'Route outline withdrawn. Verify the Highway 280 landing upstream of the dam before launching.'],
]);

export const routeOutlineNotice = (slug: string) => notices.get(slug);
