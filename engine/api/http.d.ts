import type { Server, IncomingMessage } from 'node:http';
import type { Engine } from './index.js';

export interface ApiOptions {
  /** When set, requests need "Authorization: Bearer <key>". */
  key?: string | null;
  /** Largest request. Default 50 MB. */
  maxBytes?: number;
  /** Compiles at the same time. Default: half the processors, at most 4. */
  parallel?: number;
  /** Compiles that may wait before others are refused with 503. Default 20. */
  waiting?: number;
}
/** Answers requests under /v1/, for use inside another server. */
export function createApi(engine: Engine, options?: ApiOptions): (request: Request) => Promise<Response>;
/** Starts a server of its own. Default 127.0.0.1:4681. Any other host needs a key. */
export function serveApi(engine: Engine, options?: ApiOptions & { port?: number; host?: string }): Promise<Server>;
export function serveHandler(handle: (request: Request) => Promise<Response>, options: { port: number; host?: string; allow?: (request: IncomingMessage) => boolean }): Promise<Server>;
export function isLoopback(host: string): boolean;
