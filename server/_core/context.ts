/**
 * tRPC request context
 * Built once per request in the Express middleware and passed to every procedure.
 */

import type { Request, Response } from "express";
import type { User } from "../db";

export interface TrpcContext {
  /** Authenticated user — null for unauthenticated requests */
  user: User | null;
  req: Request;
  res: Response;
}
