// Finds the names in JavaScript and where they are declared. Uses the parser inside Node, so it needs
// node --expose-internals.
const acorn = require('internal/deps/acorn/acorn/dist/acorn');

exports.parse = js => acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });

/**
 * declared: all names that are declared anywhere. references: every use and declaration of a name, with free: true
 * when nothing in the page declares it there, such as window.
 */
exports.visit = program => {
  const declared = new Set();
  const references = [];

  const declare = (scope, name) => { scope.names.add(name); declared.add(name); };
  const patternNames = (p, add) => {
    if (!p) return;
    if (p.type === 'Identifier') add(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => patternNames(q.value || q.argument, add));
    else if (p.type === 'ArrayPattern') p.elements.forEach(q => patternNames(q, add));
    else if (p.type === 'AssignmentPattern') patternNames(p.left, add);
    else if (p.type === 'RestElement') patternNames(p.argument, add);
  };
  const isFunction = n => /Function/.test(n.type);
  const children = n => Object.keys(n).filter(k => k !== 'type')
    .flatMap(k => Array.isArray(n[k]) ? n[k] : [n[k]]).filter(c => c && typeof c.type === 'string');

  // First what a scope declares, then what it uses: a function can be used above its declaration.
  const collect = (n, block, fn) => {
    if (n.type === 'VariableDeclaration') {
      n.declarations.forEach(d => patternNames(d.id, name => declare(n.kind === 'var' ? fn : block, name)));
    } else if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) {
      declare(block, n.id.name);
    } else if (/^Import.*Specifier$/.test(n.type)) {
      declare(fn, n.local.name);
    }
    if (isFunction(n)) return;
    const inner = /^(BlockStatement|For.*Statement|SwitchStatement|CatchClause|StaticBlock)$/.test(n.type)
      ? (n.scope = { names: new Set(), parent: block }) : block;
    if (n.type === 'CatchClause') patternNames(n.param, name => declare(inner, name));
    children(n).forEach(c => collect(c, inner, fn));
  };
  const known = (scope, name) => {
    for (let s = scope; s; s = s.parent) if (s.names.has(name)) return true;
    return false;
  };
  const use = (n, scope, shorthand) => references.push(
    { name: n.name, start: n.start, end: n.end, shorthand: !!shorthand, free: !known(scope, n.name) });

  const walk = (n, scope) => {
    if (n.type === 'Identifier') return use(n, scope);
    if (isFunction(n)) {
      const inner = { names: new Set(), parent: scope };
      if (n.id) {
        if (n.type === 'FunctionExpression') declare(inner, n.id.name);
        use(n.id, inner);
      }
      if (n.type !== 'ArrowFunctionExpression') inner.names.add('arguments');
      n.params.forEach(p => patternNames(p, name => declare(inner, name)));
      collect(n.body, inner, inner);
      n.params.forEach(p => walk(p, inner));
      return walk(n.body, inner);
    }
    if (/^Class/.test(n.type) && n.type !== 'ClassBody') {
      const inner = { names: new Set(), parent: scope };
      if (n.id) { declare(inner, n.id.name); use(n.id, inner); }
      if (n.superClass) walk(n.superClass, inner);
      return walk(n.body, inner);
    }
    const here = n.scope || scope;
    if (n.type === 'MemberExpression') {
      walk(n.object, here);
      return n.computed ? walk(n.property, here) : undefined;
    }
    if (n.type === 'Property' && n.shorthand) {
      const name = n.value.type === 'AssignmentPattern' ? n.value.left : n.value;
      use(name, here, true);
      return n.value.type === 'AssignmentPattern' ? walk(n.value.right, here) : undefined;
    }
    if (/^(Property|MethodDefinition|PropertyDefinition)$/.test(n.type)) {
      if (n.computed) walk(n.key, here);
      return n.value ? walk(n.value, here) : undefined;
    }
    if (/^(LabeledStatement)$/.test(n.type)) return walk(n.body, here);
    if (/^(BreakStatement|ContinueStatement|MetaProperty|ImportDeclaration)$/.test(n.type)) return undefined;
    if (n.type === 'ExportSpecifier') {
      return n.local.start === n.exported.start
        ? undefined : use(n.local, here);
    }
    children(n).forEach(c => walk(c, here));
  };

  const top = { names: new Set(), parent: null };
  collect(program, top, top);
  walk(program, top);
  return { declared, references };
};
