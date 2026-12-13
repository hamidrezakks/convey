import type { AuthIdentity } from '../modules/auth/access-policy';
import type { AuthResult } from '../modules/auth/auth.middleware';
import type { TraceContextData } from '../utils/trace-context';

export type AppEnv = {
  Variables: {
    auth: AuthResult & AuthIdentity;
    traceCtx: TraceContextData;
    traceHeader: string;
  };
};
