import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';

// After the build, stamps dist/sw.js (copied from public/sw.js) with the
// list of hashed build assets and a cache name derived from the build's
// contents. That way the service worker precaches everything on the first
// visit, and each deploy gets a fresh cache while the old one is deleted.
function serviceWorkerPrecache() {
    let outDir;
    return {
        name: 'service-worker-precache',
        apply: 'build',
        configResolved(config) {
            outDir = resolve(config.root, config.build.outDir);
        },
        closeBundle() {
            const swPath = join(outDir, 'sw.js');
            const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
                .filter(entry => entry.isFile())
                .map(entry => join(entry.parentPath, entry.name))
                .filter(file => file !== swPath)
                .sort();

            const hash = createHash('sha256');
            for (const file of files) {
                hash.update(relative(outDir, file));
                hash.update(readFileSync(file));
            }

            const assets = files
                .map(file => relative(outDir, file).replaceAll('\\', '/'))
                .filter(file => file.startsWith('assets/'))
                .map(file => `'./${file}',`)
                .join('\n    ');

            const source = readFileSync(swPath, 'utf8');
            hash.update(source); // a worker-only change also gets a new cache
            const buildId = hash.digest('hex').slice(0, 12);
            for (const marker of ['__BUILD_ID__', '/* __BUILD_ASSETS__ */']) {
                if (!source.includes(marker)) {
                    throw new Error(`public/sw.js is missing the ${marker} marker`);
                }
            }
            writeFileSync(swPath, source
                .replace('__BUILD_ID__', buildId)
                .replace('/* __BUILD_ASSETS__ */', assets));
        },
    };
}

// Relative base so the build works from any path (e.g. GitHub Pages
// project sites served under /<repo>/).
export default defineConfig({
    base: './',
    plugins: [serviceWorkerPrecache()],
});
