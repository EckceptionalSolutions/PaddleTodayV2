import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, it } from 'vitest';

const guides = [
  'README.md', 'scripts/README.md', 'docs/README.md',
  'docs/azure-container-apps-snapshots.md', 'docs/deployment-readiness.md',
  'docs/operations/deployment-workflow.md', 'docs/operations/publication-handoff.md',
  'docs/operations/workflow-runbook.md', 'docs/operations/orchestrator-runbook.md',
  'docs/operations/improvement-runbook.md',
];
const commands = JSON.parse(readFileSync('package.json', 'utf8')).scripts;

// Check the inline links and simple heading anchors used by the maintained guides.
// Historical reports may refer to paths and commands that existed only at the time.
it.each(guides)('%s references existing files, headings and npm commands', guide => {
  const text = readFileSync(guide, 'utf8');
  const missing: string[] = [];
  for (const [, link] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
    if (/^(?:[a-z]+:|\/\/)/i.test(link)) continue;
    const [path, anchor] = link.split('#');
    const target = path ? resolve(dirname(guide), path) : guide;
    if (!existsSync(target)) {
      missing.push(link);
    } else if (anchor && target.endsWith('.md')) {
      const headings = [...readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm)];
      const slugs = headings.map(([, title]) => title.trim().toLowerCase().replace(/[^\w -]/g, '').replace(/ /g, '-'));
      if (!slugs.includes(anchor)) missing.push(link);
    }
  }
  for (const [, name] of text.matchAll(/\bnpm run (\w[\w:.-]*)/g)) {
    if (!Object.hasOwn(commands, name)) missing.push('npm run ' + name);
  }
  expect(missing).toEqual([]);
});
