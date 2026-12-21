import { staticAssetUrl } from '../lib/static-asset-url.js';

// Card photos are selected per trip. A scene at a shared park or access can illustrate
// several itineraries without becoming a default for the entire river or state.
interface CardPhoto {
  trips: string[];
  file: string;
  caption: string;
  credit: string;
  source: string;
  license: string;
  terms: string;
  position: number;
}

export const cardPhotos: CardPhoto[] = [
  {
    trips: [
      'guadalupe-river-fm3351-state-park',
    ],
    file: 'guadalupe-state-park-bluff.webp',
    caption: 'Limestone bluff and trees along the water in Guadalupe River State Park',
    credit: 'Larry D. Moore',
    source: 'https://commons.wikimedia.org/wiki/File:Guadalupe_river_state_park_bluff.jpg',
    license: 'CC BY 4.0',
    terms: 'https://creativecommons.org/licenses/by/4.0',
    position: 64,
  },
  {
    trips: [
      'suwannee-river-white-springs-outpost',
    ],
    file: 'white-springs-oaks.webp',
    caption: 'Live oaks arch over the Suwannee River at White Springs',
    credit: 'Stewart Tomlinson, U.S. Geological Survey',
    source: 'https://commons.wikimedia.org/wiki/File:Suwannee_river_live_oaks.jpg',
    license: 'Public domain',
    terms: 'https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits',
    position: 52,
  },
  {
    trips: [
      'colorado-river-utley-bridge-fishermans-park',
    ],
    file: 'bastrop-bridge.webp',
    caption: 'Aerial view of the pedestrian bridge over the Colorado River in Bastrop',
    credit: 'Toniklemm',
    source: 'https://commons.wikimedia.org/wiki/File:Colorado_River_bridge_at_Bastrop_2_2020.jpg',
    license: 'CC BY-SA 4.0',
    terms: 'https://creativecommons.org/licenses/by-sa/4.0',
    position: 73,
  },
  {
    trips: [
      'rio-grande-mariscal-canyon-talley-solis',
    ],
    file: 'mariscal-tight-squeeze.webp',
    caption: 'A canoe passes between the rocks at Tight Squeeze in Mariscal Canyon',
    credit: 'NPS Photo',
    source: 'https://commons.wikimedia.org/wiki/File:Mariscal_Canyon_tight_squeeze.jpg',
    license: 'Public domain',
    terms: 'https://www.nps.gov/aboutus/disclaimer.htm',
    position: 66,
  },
  {
    trips: [
      'south-llano-river-cupgrass-state-park',
    ],
    file: 'south-llano-park.webp',
    caption: 'The South Llano River between wooded banks at South Llano River State Park',
    credit: 'Nicolas Henderson',
    source: 'https://commons.wikimedia.org/wiki/File:South_Llano_River_State_Park.jpg',
    license: 'CC BY 2.0',
    terms: 'https://creativecommons.org/licenses/by/2.0',
    position: 52,
  },
  {
    trips: [
      'suwannee-river-spirit-suwannee-state-park',
      'suwannee-river-suwannee-state-park-dowling-park',
      'suwannee-river-spirit-dowling-park',
      'suwannee-river-spirit-adams-tract',
      'suwannee-river-state-park-adams-tract',
    ],
    file: 'suwannee-river-state-park.webp',
    caption: 'Trees frame the water at Suwannee River State Park',
    credit: 'Michael Rivera',
    source: 'https://commons.wikimedia.org/wiki/File:Suwannee_River_State_Park_river_1.jpg',
    license: 'CC BY-SA 4.0',
    terms: 'https://creativecommons.org/licenses/by-sa/4.0',
    position: 60,
  },
  {
    trips: [
      'big-cypress-bayou-lake-o-pines-spillway-jefferson',
    ],
    file: 'big-cypress-jefferson.webp',
    caption: 'Bald cypress trees in Big Cypress Bayou near Jefferson',
    credit: 'Jay Carriker (JCarriker)',
    source: 'https://commons.wikimedia.org/wiki/File:Big_Cypress_Bayou.JPG',
    license: 'CC BY-SA 2.5',
    terms: 'https://creativecommons.org/licenses/by-sa/2.5',
    position: 52,
  },
  {
    trips: [
      'buffalo-bayou-sabine-street-allens-landing',
    ],
    file: 'buffalo-bayou-sabine.webp',
    caption: 'Buffalo Bayou and the Houston skyline from Sabine Street',
    credit: 'Astronautilus · www.rodjonesphotography.co.uk',
    source: 'https://commons.wikimedia.org/wiki/File:Downtown_Houston_and_Buffalo_Bayou.jpg',
    license: 'CC BY 2.0',
    terms: 'https://creativecommons.org/licenses/by/2.0',
    position: 69,
  },
  {
    trips: [
      'south-llano-river-state-park-flatrock-lane',
      'south-llano-river-state-park-junction-city-park',
    ],
    file: 'south-llano-reflections.webp',
    caption: 'Trees reflected in the South Llano River at South Llano River State Park',
    credit: 'Larry D. Moore',
    source: 'https://commons.wikimedia.org/wiki/File:South_Llano_River_at_South_Llano_River_SP_2023.jpg',
    license: 'CC BY 4.0',
    terms: 'https://creativecommons.org/licenses/by/4.0',
    position: 52,
  },
  {
    trips: [
      'colorado-river-fm580-colorado-bend',
    ],
    file: 'colorado-bend.webp',
    caption: 'The Colorado River at low water in Colorado Bend State Park',
    credit: 'Larry D. Moore',
    source: 'https://commons.wikimedia.org/wiki/File:Colorado_River_Colorado_Bend_SP_2024.jpg',
    license: 'CC BY 4.0',
    terms: 'https://creativecommons.org/licenses/by/4.0',
    position: 61,
  },
  {
    trips: [
      'san-marcos-river-city-park-smrr',
    ],
    file: 'san-marcos.webp',
    caption: 'Paddlers on the San Marcos River in San Marcos',
    credit: 'Larry D. Moore',
    source: 'https://commons.wikimedia.org/wiki/File:San_Marcos_River_San_Marcos_Texas_2023.jpg',
    license: 'CC BY 4.0',
    terms: 'https://creativecommons.org/licenses/by/4.0',
    position: 55,
  },
  {
    trips: [
      'suwannee-river-woods-ferry-spirit',
    ],
    file: 'suwannee-springs.webp',
    caption: 'Wooded bank along the Suwannee River near Suwannee Springs',
    credit: 'Michael Rivera',
    source: 'https://commons.wikimedia.org/wiki/File:Suwannee_River_near_Suwannee_Springs.JPG',
    license: 'CC BY-SA 4.0',
    terms: 'https://creativecommons.org/licenses/by-sa/4.0',
    position: 52,
  },
  {
    trips: [
      'suwannee-river-wayside-woods-ferry',
    ],
    file: 'woods-ferry.webp',
    caption: 'Wooden steps at Woods Ferry River Camp',
    credit: 'Mike Tilley',
    source: 'https://commons.wikimedia.org/wiki/File:Woods_Ferry_River_Camp_-_panoramio.jpg',
    license: 'CC BY 3.0',
    terms: 'https://creativecommons.org/licenses/by/3.0',
    position: 80,
  },
  {
    trips: [
      'suwannee-river-dowling-lafayette-blue',
      'suwannee-river-lafayette-blue-peacock-slough',
      'suwannee-river-spirit-lafayette-blue',
      'suwannee-river-state-park-lafayette-blue',
      'suwannee-river-dowling-peacock-slough',
      'suwannee-river-dowling-adams-tract',
    ],
    file: 'lafayette-blue.webp',
    caption: 'The spring run at Lafayette Blue Springs State Park',
    credit: 'Paul Clark',
    source: 'https://commons.wikimedia.org/wiki/File:Lafayette_Blue_Springs_State_Park_(Lafayette_County,FL).jpg',
    license: 'CC BY 2.0',
    terms: 'https://creativecommons.org/licenses/by/2.0',
    position: 55,
  },
  {
    trips: [
      'village-creek-fm418-state-park',
      'village-creek-fm418-baby-galvez',
      'village-creek-sh327-baby-galvez',
      'village-creek-baby-galvez-us-96',
      'village-creek-baby-galvez-state-park',
    ],
    file: 'village-creek-canoes.webp',
    caption: 'Two canoes on Village Creek near Baby Galvez',
    credit: 'NPS Photo',
    source: 'https://commons.wikimedia.org/wiki/File:Canoes_on_Village_Creek_(cd670ede-fd2f-470d-b68c-73908cc5dea6).jpg',
    license: 'Public domain',
    terms: 'https://www.nps.gov/aboutus/disclaimer.htm',
    position: 68,
  },
  {
    trips: [
      'san-antonio-river-riverdale-goliad-state-park',
    ],
    file: 'goliad-state-park.webp',
    caption: 'The San Antonio River at Goliad State Park',
    credit: 'William L. Farr',
    source: 'https://commons.wikimedia.org/wiki/File:Goliad_State_Park_%26_Historic_Site,_San_Antonio_River,_Texas.jpg',
    license: 'CC BY 4.0',
    terms: 'https://creativecommons.org/licenses/by/4.0',
    position: 52,
  },
  {
    trips: [
      'west-fork-trinity-river-panther-island-handley-ederville',
    ],
    file: 'trinity-fort-worth.webp',
    caption: 'Fort Worth skyline and river from Trinity Trails',
    credit: 'Dameon Hudson',
    source: 'https://commons.wikimedia.org/wiki/File:Trinity_Trails_(TH15)_-_Fort_Worth_-_Texas_-_USA_-_panoramio.jpg',
    license: 'CC BY 3.0',
    terms: 'https://creativecommons.org/licenses/by/3.0',
    position: 54,
  },
  {
    trips: [
      'llano-river-james-river-martin-simonsville',
    ],
    file: 'llano-rr2389.webp',
    caption: 'The Llano River at Ranch Road 2389',
    credit: 'KenB',
    source: 'https://commons.wikimedia.org/wiki/File:Llano_River_at_Ranch_Road_2389_-_panoramio.jpg',
    license: 'CC BY-SA 3.0',
    terms: 'https://creativecommons.org/licenses/by-sa/3.0',
    position: 52,
  },
  {
    trips: [
      'greens-bayou-brock-adventure-thomas-bell-foster',
    ],
    file: 'greens-bayou-kayak.webp',
    caption: 'A kayaker approaches a railroad bridge on Greens Bayou in Houston',
    credit: 'Patrick Feller',
    source: 'https://www.flickr.com/photos/nakrnsm/8629503830',
    license: 'CC BY 2.0',
    terms: 'https://creativecommons.org/licenses/by/2.0/',
    position: 84,
  },
  {
    trips: [
      'village-creek-sh327-us-96',
      'village-creek-us-96-state-park',
    ],
    file: 'village-creek-us96.webp',
    caption: 'Reflections on Village Creek at the US 96 boat launch',
    credit: 'NPS Photo / Mary Kay Manning',
    source: 'https://www.nps.gov/places/village-creek-us-96-boat-launch.htm',
    license: 'NPS use information',
    terms: 'https://www.nps.gov/aboutus/disclaimer.htm',
    position: 52,
  },
  {
    trips: [
      'village-creek-fm418-sh327',
    ],
    file: 'village-creek-fm418.webp',
    caption: 'Canoes at the FM 418 launch on Village Creek',
    credit: 'NPS Photo / Scott Sharaga',
    source: 'https://www.nps.gov/places/village-creek-fm-418-boat-launch.htm',
    license: 'NPS use information',
    terms: 'https://www.nps.gov/aboutus/disclaimer.htm',
    position: 52,
  },
];

export function getCardPhoto(slug: string) {
  const photo = cardPhotos.find(({ trips }) => trips.includes(slug));
  if (photo) return { ...photo, src: staticAssetUrl('/gallery/route-cards/' + photo.file) };
}
