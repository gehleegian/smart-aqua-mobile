// Rules for NEW passwords (signup; any future change-password screen). Login
// does not apply them. Mirrors the web's src/utils/passwordRules.ts API.
export const MIN_PASSWORD_LENGTH = 8;
export const PASSWORD_RULE_HINT = `At least ${MIN_PASSWORD_LENGTH} characters, with a letter and a number`;

/** The first rule the password breaks, or null if it meets them all. */
export function passwordRuleError(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(password)) return 'Password must include at least one letter.';
  if (!/\d/.test(password)) return 'Password must include at least one number.';
  return null;
}

export function newPasswordError(password: string, confirmPassword: string): string | null {
  if (!password || !confirmPassword) return 'Please fill in both password fields.';
  const ruleError = passwordRuleError(password);
  if (ruleError) return ruleError;
  if (password !== confirmPassword) return 'Passwords do not match.';
  return null;
}
