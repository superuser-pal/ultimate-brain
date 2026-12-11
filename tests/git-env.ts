export function disableGitAutoMaintenance(env: NodeJS.ProcessEnv = process.env): void {
  const count = Number(env.GIT_CONFIG_COUNT ?? 0) || 0;
  const entries: Array<[string, string]> = [["maintenance.auto", "false"], ["gc.auto", "0"]];
  entries.forEach(([key, value], index) => {
    env[`GIT_CONFIG_KEY_${count + index}`] = key;
    env[`GIT_CONFIG_VALUE_${count + index}`] = value;
  });
  env.GIT_CONFIG_COUNT = String(count + entries.length);
}
