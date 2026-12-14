import { type CodeLanguage, type TokenType, tokenizeCode } from '../../lib/syntax-highlight';
import { cn } from '../../lib/utils';

export interface CodeBlockProps {
  code: string;
  lang: CodeLanguage;
  className?: string;
}

const TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-slate-200',
  comment: 'text-slate-500 italic',
  string: 'text-emerald-300',
  keyword: 'text-sky-400 font-medium',
  number: 'text-amber-300',
  key: 'text-cyan-300',
};

export function CodeBlock({ code, lang, className }: CodeBlockProps) {
  const tokens = tokenizeCode(code, lang);
  let offset = 0;

  return (
    <pre className={cn('text-[11px] sm:text-xs font-mono leading-relaxed m-0', className)}>
      <code>
        {tokens.map((token) => {
          const key = `${offset}-${token.type}`;
          offset += token.value.length;
          return (
            <span key={key} className={TOKEN_CLASSES[token.type]}>
              {token.value}
            </span>
          );
        })}
      </code>
    </pre>
  );
}
