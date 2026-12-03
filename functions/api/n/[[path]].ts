// /api/n – Cloudflare Pages Function, leitet an server/nutzung.ts weiter (anonyme Nutzungsstatistik → Umami).
// env enthält UMAMI_URL, UMAMI_WEBSITE_ID und das Binding RATE_LIMITER; waitUntil lässt die Weiterleitung nach der Antwort laufen.
import { handleNutzung } from '../../../server/nutzung.ts';
import type { NutzungEnv } from '../../../server/nutzung.ts';

type PagesContext = { request: Request; env: NutzungEnv; waitUntil: (p: Promise<unknown>) => void };

export function onRequest(context: PagesContext): Promise<Response> {
  return handleNutzung(context.request, context.env, { waitUntil: (p) => context.waitUntil(p) });
}
