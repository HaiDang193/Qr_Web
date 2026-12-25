import type { UserRole } from '@qrcare/shared';

export interface AuthContext {
  userId: string;
  role: UserRole;
  sessionId: string;
  mustChangePassword: boolean;
}

declare module 'express-serve-static-core' {
  interface Request {
    /** Random id, also sent as X-Request-Id, to find a request in the logs. */
    id?: string;
    /** Set by the `authenticate` middleware. */
    auth?: AuthContext;
  }
}
