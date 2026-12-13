import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';
import { capturePins } from '../../src/lib/notification-capture';

export function contains(root: string, file: string) {
  const path = relative(root, file);
  return !isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep);
}

export async function readPins(file: string, roots: string[]) {
  const path = await realpath(file);
  if (roots.some(root => contains(root, path))) throw Error('External pins required');
  return capturePins(JSON.parse(await readFile(path, 'utf8')));
}
