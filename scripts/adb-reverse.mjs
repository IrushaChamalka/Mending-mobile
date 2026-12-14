import { spawnSync } from 'node:child_process';

for (const port of [3000, 9090]) {
  spawnSync('adb', ['reverse', `tcp:${port}`, `tcp:${port}`], {
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
}
