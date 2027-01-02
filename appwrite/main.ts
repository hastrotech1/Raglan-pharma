import { Client, Storage, TablesDB, Users } from 'node-appwrite';
import { z } from 'zod';
import { Server } from './server';
import { problem } from '@/src/mock/store/network';
import { ApiProblemError } from '@/src/services/errors';

/** What Appwrite passes to a function. */
interface Context {
  req: { headers: Record<string, string>; bodyText: string };
  res: { json: (body: unknown, status?: number) => unknown };
  error: (message: string) => void;
}

const requestSchema = z.object({ calls: z.array(z.object({ action: z.string(), args: z.array(z.unknown()) })).min(1).max(30) });

let report: (message: string) => void = () => undefined;
const server = new Server((message) => report(message));

/** The Appwrite function. Appwrite has already checked the session, and sets `x-appwrite-user-id` itself. */
export default async function main({ req, res, error }: Context): Promise<unknown> {
  report = error;
  const actorId = req.headers['x-appwrite-user-id'];
  if (!actorId) return res.json({ problem: problem(401, 'UNAUTHENTICATED', 'Sign in', 'Sign in to continue.').problem }, 401);

  let body: unknown = null;
  try {
    body = JSON.parse(req.bodyText);
  } catch {
    // Not JSON, so the check below refuses it.
  }
  const request = requestSchema.safeParse(body);
  if (!request.success) return res.json({ problem: problem(400, 'BAD_REQUEST', 'Request not understood', 'The server could not read this request.').problem }, 400);

  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT ?? '')
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID ?? '')
    // A short-lived key that Appwrite makes for this one request. No key is stored anywhere.
    .setKey(req.headers['x-appwrite-key'] ?? '');
  try {
    return res.json(await server.handle({ database: new TablesDB(client), accounts: new Users(client), files: new Storage(client) }, actorId, request.data.calls));
  } catch (failure) {
    if (failure instanceof ApiProblemError) return res.json({ problem: failure.problem }, failure.problem.status);
    throw failure;
  }
}
