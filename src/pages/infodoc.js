import { sheetHtml } from '@/scripts/infodoc.js';

export const prerender = false;

export async function GET({ locals, request }) {
    const html = await sheetHtml('1930264270', locals.runtime.caches, new URL(request.url).origin);

    return new Response(html, {
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
        },
    });
}
