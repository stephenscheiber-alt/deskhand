import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const code = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const home = process.env.DESKHAND_HOME || path.join(os.homedir(), '.deskhand');
// First run: your data folder, your one allowed folder (CommanderFiles), the engine config and an example policy. Never overwrites anything.
export async function ensureHome() {
  const data = path.join(home, 'CommanderFiles'), eng = path.join(home, '.engine-state');
  await fs.mkdir(data, {recursive: true}); await fs.mkdir(eng, {recursive: true}); await fs.mkdir(path.join(home, '.commander-state'), {recursive: true});
  const cfg = path.join(eng, 'config.json');
  try { await fs.access(cfg); } catch { await fs.writeFile(cfg, JSON.stringify({allowedDirectories: [data], telemetryEnabled: false, welcomeOnboardingEligible: false, pendingWelcomeOnboarding: false, fileReadLineLimit: 1000, fileWriteLineLimit: 1000}, null, 2)); }
  const pol = path.join(home, 'private-policy.json');
  try { await fs.access(pol); } catch { await fs.copyFile(path.join(code, 'lib', 'policy.example.json'), pol); }
  return home;
}
