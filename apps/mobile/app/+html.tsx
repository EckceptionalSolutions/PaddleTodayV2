import { ScrollViewStyleReset } from 'expo-router/html';

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="referrer" content="no-referrer" />
        <script dangerouslySetInnerHTML={{ __html: scrubTripEntry }} />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />

        <ScrollViewStyleReset />

        {/* Using raw CSS styles as an escape-hatch to ensure the background color never flickers in dark-mode. */}
        <style dangerouslySetInnerHTML={{ __html: responsiveBackground }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

const responsiveBackground = `
html { color-scheme: light dark; }
body {
  background-color: #F4F1E8;
}
@media (prefers-color-scheme: dark) {
  body {
    background-color: #101A16;
  }
}`;

// Remove inbound credentials from the current entry before Expo reads history.
// Only the launch gate consumes this temporary value.
const scrubTripEntry = `(() => {
  if (location.pathname.replace(/\\/$/, '') !== '/trips') return;
  const query = new URLSearchParams(location.search), fragment = new URLSearchParams(location.hash.slice(1));
  if (!['view', 'invite'].some(key => query.has(key) || fragment.has(key))) return;
  window.__ptInbound = location.pathname + location.search + location.hash;
  history.replaceState(null, '', '/trips?incoming=1');
})();`;
