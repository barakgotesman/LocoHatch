import { z } from 'zod';

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  /** Set to "true" behind a proxy (Railway) so limits apply per real client. */
  TRUST_PROXY: z.stringbool().default(false),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * Parse and validate process env. Fails fast at startup so a bad deploy never half-runs.
 * @param raw - the raw environment, usually process.env
 * @returns typed config
 * @throws if a variable is invalid
 */
export function loadEnv(raw: NodeJS.ProcessEnv): Env {
  return EnvSchema.parse(raw);
}
