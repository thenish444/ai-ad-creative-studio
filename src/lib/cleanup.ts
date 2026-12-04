import 'server-only';
import { DATA_ROOT, deleteProject, listProjects } from './db';
import { expired, runAs, userFolders } from './hosted';

/** Hosted mode: remove projects (and their files) once they are older than the retention period. */
export function cleanup() {
  let removed = 0;
  for (const folder of userFolders(DATA_ROOT)) {
    try {
      runAs({ uid: folder, email: '', keys: {} }, () => {
        for (const p of listProjects()) if (expired(p.created_at)) { deleteProject(p.id); removed++; }
      });
    } catch (e) { console.error('cleanup', folder, e); }
  }
  if (removed) console.log(`cleanup: removed ${removed} expired projects`);
  return removed;
}
