import { guideMarkdown, guides } from '@/lib/llms';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map(({ file }) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const guide = guides.find((entry) => entry.file === file);
  if (!guide) return new Response(null, { status: 404 });
  return new Response(await guideMarkdown(guide), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}
