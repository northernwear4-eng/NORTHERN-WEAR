/**
 * Copies server field errors ({ email: '...' }) onto a React Hook Form instance,
 * so API validation shows inline exactly like client validation.
 * Returns true if any field error was applied.
 */
export function applyServerErrors(error, setError) {
  const fields = error?.fields;
  if (!fields) return false;
  let applied = false;
  for (const [name, message] of Object.entries(fields)) {
    setError(name, { type: 'server', message }, { shouldFocus: !applied });
    applied = true;
  }
  return applied;
}
