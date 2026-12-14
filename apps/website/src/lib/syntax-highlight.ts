export type CodeLanguage = 'ts' | 'py' | 'go' | 'bash' | 'json' | 'sql';
export type TokenType = 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'key';

export interface HighlightToken {
  type: TokenType;
  value: string;
}

const KEYWORDS: Record<CodeLanguage, Set<string>> = {
  ts: new Set([
    'import',
    'from',
    'export',
    'const',
    'let',
    'async',
    'await',
    'function',
    'return',
    'if',
    'else',
    'for',
    'of',
    'new',
    'type',
    'as',
    'throw',
    'true',
    'false',
    'null',
    'undefined',
  ]),
  py: new Set([
    'import',
    'from',
    'as',
    'def',
    'async',
    'await',
    'return',
    'if',
    'elif',
    'else',
    'for',
    'in',
    'not',
    'and',
    'or',
    'raise',
    'True',
    'False',
    'None',
  ]),
  go: new Set([
    'package',
    'import',
    'func',
    'return',
    'if',
    'else',
    'for',
    'range',
    'var',
    'const',
    'type',
    'struct',
    'interface',
    'nil',
    'true',
    'false',
    'defer',
  ]),
  bash: new Set(['curl', 'export', 'bun', 'go', 'python', 'docker', 'cd', 'cp', 'echo']),
  json: new Set(['true', 'false', 'null']),
  sql: new Set([
    'SELECT',
    'FROM',
    'WHERE',
    'ORDER',
    'BY',
    'ASC',
    'DESC',
    'LIMIT',
    'FOR',
    'UPDATE',
    'SKIP',
    'LOCKED',
    'BEGIN',
    'COMMIT',
    'INSERT',
    'INTO',
    'VALUES',
    'AND',
    'OR',
    'begin',
    'commit',
  ]),
};

function getCommentPrefix(lang: CodeLanguage): string {
  if (lang === 'py' || lang === 'bash') return '#';
  if (lang === 'sql') return '--';
  if (lang === 'json') return '';
  return '//';
}

export function tokenizeCode(code: string, lang: CodeLanguage): HighlightToken[] {
  if (!code) return [];

  const tokens: HighlightToken[] = [];
  const commentPrefix = getCommentPrefix(lang);
  const keywordSet = KEYWORDS[lang];
  let i = 0;

  const push = (type: TokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < code.length) {
    if (commentPrefix && code.startsWith(commentPrefix, i)) {
      const prevChar = i > 0 ? code[i - 1] : '\n';
      if (commentPrefix !== '#' || prevChar === '\n' || /\s/.test(prevChar)) {
        const end = code.indexOf('\n', i);
        const sliceEnd = end === -1 ? code.length : end;
        push('comment', code.slice(i, sliceEnd));
        i = sliceEnd;
        continue;
      }
    }

    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === '\\' && j + 1 < code.length) {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        if (quote !== '`' && code[j] === '\n') {
          break;
        }
        j++;
      }
      const raw = code.slice(i, j);
      let k = j;
      while (k < code.length && (code[k] === ' ' || code[k] === '\t')) k++;
      const isKey = quote === '"' && code[k] === ':';
      push(isKey ? 'key' : 'string', raw);
      i = j;
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[A-Za-z0-9_$-]/.test(code[j])) j++;
      const word = code.slice(i, j);
      if (keywordSet.has(word)) {
        push('keyword', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < code.length && /[0-9._]/.test(code[j])) j++;
      push('number', code.slice(i, j));
      i = j;
      continue;
    }

    push('plain', ch);
    i++;
  }

  return tokens;
}
