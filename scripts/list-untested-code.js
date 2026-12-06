// Lista, em Markdown, as funções e linhas sem teste dos arquivos de src/
// alterados no PR.
//
// O SonarQube Cloud mostra a cobertura por arquivo e por linha; este script
// junta as funções que nenhum teste chamou, para o dev ver direto no resumo
// do CI o que ainda falta testar.
//
// Uso (job sonarqube do CI, depois de npm run test:ci): os arquivos alterados
// entram pela entrada padrão, um por linha.
//   git diff --name-only --diff-filter=AM origin/develop...HEAD -- src \
//     | node scripts/list-untested-code.js coverage/lcov.info
//
// É só um relatório: não reprova o PR.

import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

const [reportPath] = process.argv.slice(2);

// Caminhos dos arquivos alterados no PR, um por linha (saída do git diff).
function changedFilesFromStdin() {
  return new Set(readFileSync(0, 'utf8').split('\n').filter(Boolean));
}

// Devolve { arquivo: { functions: [{ line, hits }], lines: [{ line, hits }] } }
function parseLcov(text) {
  const files = {};
  let current = null;
  let functionLines = {};
  for (const row of text.split('\n')) {
    if (row.startsWith('SF:')) {
      current = { functions: [], lines: [] };
      functionLines = {};
      files[row.slice(3)] = current;
    } else if (row.startsWith('FN:') && current) {
      const [line, name] = row.slice(3).split(',');
      functionLines[name] = Number(line);
    } else if (row.startsWith('FNDA:') && current) {
      const [hits, name] = row.slice(5).split(',');
      current.functions.push({ line: functionLines[name], hits: Number(hits) });
    } else if (row.startsWith('DA:') && current) {
      const [line, hits] = row.slice(3).split(',');
      current.lines.push({ line: Number(line), hits: Number(hits) });
    }
  }
  return files;
}

// O relatório do v8 não traz o nome da função: ele sai da linha do código.
// Só funções declaradas com nome entram na lista; callbacks e handlers do
// template (sem nome) são contados à parte.
function functionName(sourceLines, line) {
  const code = (sourceLines[line - 1] || '').trim();
  const match =
    code.match(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([\w$]+)/) ||
    code.match(
      /^(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\(|function\b|[\w$]+\s*=>)/
    );
  return match ? match[1] : null;
}

function compact(numbers) {
  const parts = [];
  let start = null;
  let previous = null;
  for (const number of [...numbers].sort((a, b) => a - b)) {
    if (start === null) {
      start = previous = number;
    } else if (number === previous + 1) {
      previous = number;
    } else {
      parts.push(start === previous ? `${start}` : `${start}-${previous}`);
      start = previous = number;
    }
  }
  if (start !== null) {
    parts.push(start === previous ? `${start}` : `${start}-${previous}`);
  }
  return parts.join(', ');
}

function main() {
  console.log('## Untested code in the files changed by this PR\n');
  if (!reportPath) {
    console.log('Usage: git diff --name-only ... | list-untested-code.js <lcov.info>');
    return;
  }
  if (!existsSync(reportPath)) {
    console.log(`Coverage report \`${reportPath}\` not found.`);
    return;
  }

  const coverage = parseLcov(readFileSync(reportPath, 'utf8'));
  const changed = changedFilesFromStdin();
  const rows = [];
  for (const file of Object.keys(coverage).sort((a, b) => a.localeCompare(b))) {
    if (!changed.has(file) || !existsSync(file)) continue;
    const { functions, lines } = coverage[file];
    const missingLines = lines.filter((l) => l.hits === 0).map((l) => l.line);
    if (missingLines.length === 0) continue;
    const sourceLines = readFileSync(file, 'utf8').split('\n');
    const untested = functions
      .filter((f) => f.hits === 0 && f.line)
      .sort((a, b) => a.line - b.line);
    const named = untested
      .map((f) => ({ name: functionName(sourceLines, f.line), line: f.line }))
      .filter((f) => f.name)
      .map((f) => `\`${f.name}\` (line ${f.line})`);
    const unnamed = untested.length - named.length;
    if (unnamed > 0) named.push(`${unnamed} callback(s) or template handler(s)`);
    rows.push(
      `| \`${file}\` | ${named.join('<br>') || 'none'} | ${missingLines.length} of ${lines.length} | ${compact(missingLines)} |`
    );
  }

  if (rows.length === 0) {
    console.log('Every line of the changed files that counts for coverage is tested.');
    return;
  }

  console.log('| File | Functions never called by a test | Lines without a test | Line numbers |');
  console.log('|---|---|---|---|');
  rows.forEach((row) => console.log(row));
  console.log(
    '\nA function or component with logic (decides, calculates, validates, checks a permission or handles an error) needs a test. Code with no logic does not: say so in a PR comment.'
  );
}

main();
