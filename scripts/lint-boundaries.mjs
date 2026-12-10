import { dirname, relative, resolve, sep } from 'node:path';

const source = resolve(import.meta.dirname, '../src');

function destination(filename, specifier) {
  if (specifier.startsWith('@/')) return resolve(source, specifier.slice(2));
  if (specifier.startsWith('.')) return resolve(dirname(filename), specifier);
  return null;
}

function isAllowed(from, to) {
  const [layer, feature] = from;
  const [targetLayer, targetFeature, ...targetPath] = to;
  if (layer === 'core') return targetLayer !== 'features' && targetLayer !== 'app';
  if (layer === 'features' && targetLayer === 'app') return false;
  if (targetLayer !== 'features') return true;
  if (!targetFeature) return false;
  if (layer === 'features' && feature === targetFeature) return true;

  const entry = targetPath.join('/').replace(/\.[cm]?[jt]sx?$/, '');
  if (entry === '' || entry === 'index') return true;
  return layer !== 'features' && ['server', 'server/index', 'config'].includes(entry);
}

export const moduleBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      boundary:
        'Import features through their public entry points and follow app → features → core.',
    },
  },
  create(context) {
    const from = relative(source, context.filename).split(sep);
    function check(node) {
      const sourceNode = node.source;
      const specifier =
        sourceNode?.type === 'TemplateLiteral' && sourceNode.expressions.length === 0
          ? sourceNode.quasis[0]?.value.cooked
          : sourceNode?.value;
      if (typeof specifier !== 'string') return;
      const target = destination(context.filename, specifier);
      if (target && !isAllowed(from, relative(source, target).split(sep))) {
        context.report({ node: sourceNode, messageId: 'boundary' });
      }
    }
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      TSImportType: check,
    };
  },
};
