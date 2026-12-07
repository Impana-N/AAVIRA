import type { Db } from './db/index.js';
import type { SessionRow, UserRow } from './db/types.js';

declare global {
  namespace Express {
    interface Request {
      db: Db;
      user?: UserRow;
      session?: SessionRow;
      rawBody?: string;
    }
  }
}

export {};
