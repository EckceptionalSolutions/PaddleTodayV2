import ts from 'typescript';

// Work on literal nodes only so hand-authored expressions and comments survive.
function shareRouteReferences(source: string, tableName: string, minimumUses: number,
  referenceKey: (node: ts.ObjectLiteralExpression) => string | undefined) {
  const tree = ts.createSourceFile('routes.ts', source, ts.ScriptTarget.Latest, true);
  const groups = new Map<string, Map<string, ts.ObjectLiteralExpression[]>>();
  function visit(node: ts.Node) {
    if (ts.isObjectLiteralExpression(node)) {
      const key = referenceKey(node);
      if (key) {
        let value: string;
        try {
          value = JSON.stringify(JSON.parse(node.getText(tree)));
        } catch {
          return;
        }
        const variants = groups.get(key) ?? new Map<string, ts.ObjectLiteralExpression[]>();
        const uses = variants.get(value) ?? [];
        uses.push(node);
        variants.set(value, uses);
        groups.set(key, variants);
        return;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);

  const definitions: string[] = [];
  const edits: { start: number; end: number; text: string }[] = [];
  for (const [key, variants] of groups) {
    // The same label can describe different URLs, providers, or gauge contracts.
    if (variants.size !== 1) continue;
    const [[json, uses]] = variants;
    if (uses.length < minimumUses || !uses.some(node => node.getText(tree).includes('\n'))) continue;
    const quotedKey = JSON.stringify(key);
    const literal = JSON.stringify(JSON.parse(json), null, 2).replaceAll('\n', '\n  ');
    definitions.push(`  ${quotedKey}: ${literal},`);
    for (const node of uses) {
      edits.push({ start: node.getStart(tree), end: node.end, text: `{ ...${tableName}[${quotedKey}] }` });
    }
  }
  if (!definitions.length) return source;
  const firstDeclaration = tree.statements.find(node => !ts.isImportDeclaration(node))!;
  edits.push({
    start: firstDeclaration.getStart(tree), end: firstDeclaration.getStart(tree),
    text: `const ${tableName} = {\n${definitions.join('\n')}\n} as const;\n\n`,
  });
  return applyEdits(source, edits);
}

function applyEdits(source: string, edits: { start: number; end: number; text: string }[]) {
  const chunks: string[] = [];
  let offset = 0;
  for (const edit of edits.sort((left, right) => left.start - right.start)) {
    chunks.push(source.slice(offset, edit.start), edit.text);
    offset = edit.end;
  }
  return chunks.join('') + source.slice(offset);
}

function propertyName(node: ts.Node) {
  if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
    return node.name.text;
  }
}

function stringField(node: ts.ObjectLiteralExpression, name: string) {
  const field = node.properties.find(property => propertyName(property) === name);
  if (field && ts.isPropertyAssignment(field) && ts.isStringLiteral(field.initializer)) return field.initializer.text;
}

function compactRouteSources(source: string) {
  return shareRouteReferences(source, 'routeSources', 3, node => {
    const parent = node.parent;
    if (propertyName(parent) === 'thresholdSource' ||
        (ts.isArrayLiteralExpression(parent) && propertyName(parent.parent) === 'sourceLinks')) {
      return stringField(node, 'label');
    }
  });
}

function compactSeasonMonths(source: string) {
  const tree = ts.createSourceFile('routes.ts', source, ts.ScriptTarget.Latest, true);
  const edits: { start: number; end: number; text: string }[] = [];
  function visit(node: ts.Node) {
    if (ts.isArrayLiteralExpression(node) && propertyName(node.parent) === 'seasonMonths') {
      const literal = node.getText(tree);
      if (!literal.includes('\n') || !/^\[[\s\d,]+\]$/.test(literal)) return;
      const months = node.elements.map(element => Number(element.getText(tree)));
      const first = months[0], last = months[months.length - 1];
      if (months.length > 1 && first >= 1 && last <= 12 && months.every((month, i) => month === first + i)) {
        edits.push({ start: node.getStart(tree), end: node.end, text: `monthsInRange(${first}, ${last})` });
      }
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  if (!edits.length) return source;
  const firstDeclaration = tree.statements.find(node => !ts.isImportDeclaration(node))!;
  const offset = firstDeclaration.getStart(tree);
  edits.push({ start: offset, end: offset, text: "import { monthsInRange } from '../route-season';\n\n" });
  return applyEdits(source, edits);
}

function compactRouteGauges(source: string) {
  return shareRouteReferences(source, 'routeGauges', 2, node => {
    if (propertyName(node.parent) !== 'gaugeSource') return;
    const id = stringField(node, 'id');
    const kind = stringField(node, 'kind');
    const metric = stringField(node, 'metric');
    if (id && kind && metric) return [id, kind, metric].join('/');
  });
}

export function compactStateRouteModule(source: string) {
  return compactRouteGauges(compactSeasonMonths(compactRouteSources(source)));
}
