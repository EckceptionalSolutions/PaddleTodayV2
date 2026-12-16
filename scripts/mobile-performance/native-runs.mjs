// The Home timer fires once per JS entry. Keep the first measurement of
// each interaction in that run, even if a tester scrolls or opens cards again.
export async function collectNativeRuns(lines, platform) {
  const samples = { home: [], detail: [], access: [], scrollFrameMean: [], scrollFrameMax: [] };
  let current;
  function finish() {
    if (!current) return;
    for (const [name, values] of Object.entries(samples)) {
      if (!current.has(name)) throw Error('Incomplete native run. Missing ' + name);
      values.push(current.get(name));
    }
  }
  for await (const line of lines) {
    if (!line.includes('[paddle-timing]')) continue;
    const marker = line.match(/\[paddle-timing\][^{]*(\{[^}]+\})/);
    if (!marker) throw Error('Malformed native timing');
    const { platform: os, metric, ms } = JSON.parse(marker[1]);
    if (os !== platform || !Object.hasOwn(samples, metric) || !Number.isFinite(ms) || ms <= 0) {
      throw Error('Unexpected native timing. Use one device and build per capture.');
    }
    if (metric === 'home') {
      finish();
      current = new Map();
    }
    if (!current) throw Error('Start the capture before Home loads');
    if (!current.has(metric)) current.set(metric, ms);
  }
  finish();
  if (samples.home.length < 5) throw Error('Require at least five complete native runs');
  return samples;
}
