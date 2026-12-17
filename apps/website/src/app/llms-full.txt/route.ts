import { guideMarkdown, guides } from '@/lib/llms';

export const dynamic = 'force-static';

export async function GET() {
  const pages = await Promise.all(guides.map(guideMarkdown));
  return new Response(pages.join('\n---\n\n'));
}
