// Task of a branch (specs 10, D-31): `task/T-xxx-<slug>` is controlled; `task/V-xx-…`,
// `fix/T-xxx-…` (fix of a task already merged, T-109), `dependabot/*`, `staging` and `main` are
// not; any other branch fails.
export type BranchKind =
  | { readonly kind: 'task'; readonly taskId: string }
  | { readonly kind: 'uncontrolled' }
  | { readonly kind: 'invalid' };

export const classifyBranch = (name: string): BranchKind => {
  const task = /^task\/(T-\d+)-[a-z0-9][a-z0-9-]*$/.exec(name);
  if (task?.[1]) return { kind: 'task', taskId: task[1] };
  if (/^task\/V-\d+-[a-z0-9][a-z0-9-]*$/.test(name)) return { kind: 'uncontrolled' };
  if (/^fix\/T-\d+-[a-z0-9][a-z0-9-]*$/.test(name)) return { kind: 'uncontrolled' };
  if (name.startsWith('dependabot/') || name === 'staging' || name === 'main') {
    return { kind: 'uncontrolled' };
  }
  return { kind: 'invalid' };
};
