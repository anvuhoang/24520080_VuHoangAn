// Exercise/shared/contracts/src/auth.ts — the sign-in form.
import { z } from 'zod';

export const PASSWORD_MIN = 8;

export const CredentialsSchema = z.object({
  email: z.email({ error: 'Enter a valid email address.' }),
  password: z
    .string()
    .min(PASSWORD_MIN, { error: `Password must have at least ${PASSWORD_MIN} characters.` })
    .max(128, { error: 'Password must have at most 128 characters.' }),
});
export type Credentials = z.infer<typeof CredentialsSchema>;

// Field -> first message, for the form. Pure.
export function credentialErrors(values: unknown): Partial<Record<keyof Credentials, string>> {
  const result = CredentialsSchema.safeParse(values);
  if (result.success) return {};
  const errors: Partial<Record<keyof Credentials, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === 'email' || field === 'password') && errors[field] === undefined) errors[field] = issue.message;
  }
  return errors;
}
