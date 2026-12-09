const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('../frontend/index.html', 'utf8');
const get = (begin, end) => html.slice(html.indexOf(begin), html.indexOf(end, html.indexOf(begin)));
const demo = vm.runInNewContext([
  'const t = (en, ar) => [en, ar];',
  get('const P=[', 'const CATS='),
  get('const EXP=[', 'const PAGES='),
  get('const QA=[', ';\n',),
  get('const ACTS=[', 'let PB='),
  get('const FUNDS=[', 'function funding'),
  '({products:P, experiences:EXP, activities:ACTS, funds:FUNDS, answers:QA.map(([re,text])=>[re.source,text()])})'
].join('\n').replace('\nconst ACTS=', ';\nconst ACTS='));
fs.writeFileSync('src/demo.json', JSON.stringify(demo, null, 2) + '\n');
