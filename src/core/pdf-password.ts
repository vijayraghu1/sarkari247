export function passwordProblem(password: string) {
  if (!password.trim()) return 'Enter a new password.';
  if (password.trim() !== password) return 'Remove spaces at the start or end.';
  if (Array.from(password).length < 8) return 'Use at least 8 characters.';
  if (new TextEncoder().encode(password).length > 127)
    return 'Use a shorter password. PDF passwords are limited to 127 UTF-8 bytes.';
  return '';
}
