// Keep the source endpoints and original estimates for audit. Facilities on
// either side of a barrier do not establish a single, usable paddle route.
const rumfordFalls = 'The FERC Rumford Falls assessment maps the Rumford and Mexico launches on opposite sides of the project and a separate portage. This two-endpoint route omits the dams, take-out, carry and re-entry. Verify lawful current transfers, separate water legs and revised timing before reinstatement. See https://www.maine.gov/dep/ftp/HYDRO/WaterQualityCertifications/Rumford-Falls/archive/record%20material%20added%20by%20department%20staff/20240813_FERC%20to%20RFH_Rumford%20Falls%20FEA%20Final.pdf#page=89 (figure 15) and https://untamedmainer.com/wp-content/uploads/2016/09/Mahoosucs-Access-Sites.pdf#page=9 .';

const mattaseunk = 'The trail map from Medway requires a carry at Mattaseunk Dam. The two-endpoint trip omits that transfer. Verify both portage endpoints, current access and separately mapped legs before restoring this route. See https://www.penobscotriverpaddlingtrail.org/wp-content/uploads/2025/03/prpt-maps-2025.pdf#page=2 .';
const westEnfield = 'The West Enfield Dam portage at Merrill Brook separates the upper and lower water legs. The two-endpoint line does not establish safe passage. Verify both portage endpoints, launch names, mileages and the separate legs before restoring the trip. See https://www.penobscotriverpaddlingtrail.org/wp-content/uploads/2025/03/prpt-maps-2025.pdf#page=6 .';

export const maineTransferHolds: Readonly<Record<string, string>> = {
  'penobscot-river-medway-lincoln': mattaseunk,
  'penobscot-river-lincoln-passadumkeag': westEnfield,
  'penobscot-river-medway-greenbush': mattaseunk + ' ' + westEnfield,
  'androscoggin-river-hanover-mexico': rumfordFalls,
  'androscoggin-river-mexico-rumford': rumfordFalls,
  'androscoggin-river-turner-durham': 'The Turner to Durham itinerary crosses Gulf Island, Deer Rips and Lewiston Falls. The trail guide identifies separate portages and access sites. The stored line and shuttle do not establish the required land transfers. Verify each landing, legal transfer and relaunch, and rebuild the individual legs before publication. See https://lewistonfalls.brookfieldusprojects.com/faq/ and https://untamedmainer.com/wp-content/uploads/2016/09/Androscoggin-River-Trail-Access-Sites_Lower-Androscoggin_Riverlands.pdf#page=9 (pages 9–14).',
  'penobscot-river-t3r11-medway': 'The upriver T3 R11 WELS to Medway itinerary spans the West Branch hydro corridor. Maine DEP maps Quakish Lake, Dolby, East Millinocket and Medway dams in this corridor. The route lists no verified staged passage, legal transfers or relaunch sites. Confirm the intended reach, whitewater classification, independent legs, camping and total time before reinstatement. See https://www.maine.gov/dep/water/monitoring/classification/reclass-presentation-DEP-public-mtgs-may2018.pdf#page=20 and https://www.maine.gov/dacf/parks/water_activities/boating/public_boat_launches/boat_sites.shtml .',
};
