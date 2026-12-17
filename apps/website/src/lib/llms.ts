import { docs } from '../../.source/server';
import navigation from '../../content/docs/meta.json';

const origin = 'https://convey.kks.sh';

const pages = navigation.pages.flatMap((item) =>
  item === 'integrations'
    ? [
        '---Provider setup---',
        ...docs
          .map((doc) => doc.info.path)
          .filter((path) => path.startsWith('integrations/'))
          .map((path) => path.slice(0, -4))
          .sort(),
      ]
    : [item],
);
const filename = (slug: string) => `${slug.replace('integrations/', 'integration-')}.md`;

export const guides = pages
  .filter((slug) => !slug.startsWith('---'))
  .map((slug) => {
    const doc = docs.find((entry) => entry.info.path === `${slug}.mdx`);
    if (!doc) throw new Error(`Missing guide: ${slug}`);
    return { doc, file: filename(slug), url: `${origin}/llms/${filename(slug)}` };
  });

export function indexMarkdown() {
  const lines = ['# Convey', '', `> ${guides[0].doc.description}`, '', '## Documentation', ''];
  for (const item of pages) {
    if (item.startsWith('---')) {
      lines.push('', `## ${item.slice(3, -3)}`, '');
      continue;
    }
    const guide = guides.find(({ file }) => file === filename(item));
    if (guide) lines.push(`- [${guide.doc.title}](${guide.url}): ${guide.doc.description}`);
  }
  lines.push('', '## Optional', '', `- [Complete documentation](${origin}/llms-full.txt)`, '');
  return lines.join('\n');
}

export async function guideMarkdown({ doc }: (typeof guides)[number]) {
  // Keep fenced examples byte-for-byte intact, including imports and JSX.
  const body = (await doc.getText('processed'))
    .split(/(^```[^\n]*\n[\s\S]*?^```$)/gm)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/^[ \t]*<Tab value="([^"]+)">$/gm, '**$1**\n')
            .replace(/^<Callout [^>]*title="([^"]+)">$/gm, '**$1**\n')
            .replace(/^[ \t]*<Card title="([^"]+)" href="([^"]+)">\n[ \t]*/gm, '- [$1]($2) — ')
            .replace(/^[ \t]*<(?:\/?Tabs|\/?Cards|\/Tab|\/Card|\/Callout)\b[^>]*>\n?/gm, '')
            .replace(/\]\(\/docs\/integrations\/([\w-]+)\)/g, `](${origin}/llms/integration-$1.md)`)
            .replace(/\]\(\/docs\/([\w-]+)(#[^)]*)?\)/g, `](${origin}/llms/$1.md$2)`)
            .replace(/\n{3,}/g, '\n\n'),
    )
    .join('')
    .trim();
  const heading = body.startsWith('# ') ? '' : `# ${doc.title}\n\n`;
  return `${heading}${body}\n`;
}
