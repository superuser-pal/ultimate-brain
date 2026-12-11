import { KIT_FILE, matchesAny } from "./link-kit.ts";
import { assertAncestor, headCommit, openRepo, repoChanges, resolveCommit, type LinkedRepo, type RepoFile } from "./repos.ts";

export async function changesToIngest(repo: LinkedRepo, home?: string): Promise<{ path: string; to: string; files: RepoFile[]; deleted: string[] }> {
  const path = await openRepo(repo, home);
  const to = await headCommit(path);
  if (repo.commit !== "") {
    await resolveCommit(path, repo.commit);
    await assertAncestor(path, repo.commit, to);
  }
  const changes = await repoChanges(path, repo.patterns, repo.commit, to);
  const readable = (file: string) => file !== KIT_FILE && !matchesAny(repo.never_read, file);
  return { path, to, files: changes.files.filter((file) => readable(file.path)), deleted: changes.deleted.filter(readable) };
}
