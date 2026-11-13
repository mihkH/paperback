import { handleFetch } from './_lib/handler';

export async function GET(request: Request): Promise<Response> {
  return handleFetch(request);
}
