import { object, string, type InferType } from 'yup';

/** Messages are keys in the `Auth.errors` namespace, shared by forms and Server Actions. */
export const signInSchema = object({
  email: string().trim().required('emailRequired').email('emailInvalid'),
  password: string().required('passwordRequired').max(128, 'passwordTooLong'),
});

/** Password rules follow security.md: 12 to 128 characters, no composition rules. */
export const registerSchema = object({
  displayName: string().trim().required('displayNameRequired').max(60, 'displayNameTooLong'),
  email: string().trim().required('emailRequired').email('emailInvalid'),
  password: string()
    .required('passwordRequired')
    .min(12, 'passwordTooShort')
    .max(128, 'passwordTooLong'),
});

export type SignInInput = InferType<typeof signInSchema>;
export type RegisterInput = InferType<typeof registerSchema>;

/** Outcome codes the forms translate (Auth.errors.<code>). */
export type AuthFailure =
  | 'invalidCredentials'
  | 'rateLimited'
  | 'emailTaken'
  | 'registrationInvalid'
  | 'registrationDisabled'
  | 'unavailable';

export type AuthActionResult =
  | { status: 'error'; failure: AuthFailure }
  | { status: 'invalid'; fieldErrors: Record<string, string> };
