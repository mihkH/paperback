import { handleFetch } from './_lib/handler.js';

export async function GET(request: Request): Promise<Response> {
  return handleFetch(request);
}
