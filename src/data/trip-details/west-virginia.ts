import { verifiedTripDetailsFromRoutes } from './verified-trip-details';
import { westVirginiaRoutes } from '../routes/west-virginia';

// Keep trip-detail access and logistics synchronized with the researched route
// records. The route file is the canonical source for this cohort.
export const westVirginiaRiverTripDetails = verifiedTripDetailsFromRoutes(westVirginiaRoutes);
