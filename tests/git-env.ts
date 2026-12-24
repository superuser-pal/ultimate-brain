type Entry = [key: string, value: string];

const IDENTITY = ["GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL", "EMAIL"];

function addGitConfig(env: NodeJS.ProcessEnv, entries: Entry[]): void {
  const count = Number(env.GIT_CONFIG_COUNT ?? 0) || 0;
  entries.forEach(([key, value], index) => {
    env[`GIT_CONFIG_KEY_${count + index}`] = key;
    env[`GIT_CONFIG_VALUE_${count + index}`] = value;
  });
  env.GIT_CONFIG_COUNT = String(count + entries.length);
}

export function disableGitAutoMaintenance(env: NodeJS.ProcessEnv = process.env): void {
  addGitConfig(env, [["maintenance.auto", "false"], ["gc.auto", "0"]]);
}

export function hideMachineGitIdentity(env: NodeJS.ProcessEnv = process.env): void {
  for (const name of IDENTITY) delete env[name];
  env.GIT_CONFIG_GLOBAL = `${import.meta.dirname}/empty.gitconfig`;
  env.GIT_CONFIG_NOSYSTEM = "1";
  addGitConfig(env, [["user.useConfigOnly", "true"]]);
}

hideMachineGitIdentity();
