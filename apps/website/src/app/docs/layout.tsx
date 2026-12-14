import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { source } from '@/lib/source';

export default function RootDocsLayout({ children }: { children: ReactNode }) {
  return (
    <DocsLayout
      tree={source.pageTree}
      nav={{
        title: (
          <div className="flex items-center gap-2 font-display font-bold text-base text-fd-foreground">
            <div className="w-7 h-7 rounded-lg bg-zinc-950 dark:bg-blue-600 text-white flex items-center justify-center">
              <Zap className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            </div>
            <span className="tracking-tight">CONVEY</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 font-medium">
              Docs
            </span>
          </div>
        ),
      }}
      links={[
        { text: 'Home', url: '/' },
        { text: 'Quickstart', url: '/docs/quickstart' },
        { text: 'Examples', url: '/docs/examples' },
        { text: 'API Reference', url: '/docs/api-reference' },
        { text: 'Go Gateway', url: '/docs/gateway' },
        { text: 'GitHub', url: 'https://github.com/hamidrezakks/convey', external: true },
      ]}
    >
      {children}
    </DocsLayout>
  );
}
