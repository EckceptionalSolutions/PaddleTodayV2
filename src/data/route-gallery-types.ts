export interface RouteGalleryPhoto {
  id: string;
  src: string;
  alt: string;
  caption: string;
  credit?: string;
  takenLabel?: string;
  attribution?: {
    sourceUrl: string;
    sourceTitle?: string;
    licenseUrl: string;
  };
}
