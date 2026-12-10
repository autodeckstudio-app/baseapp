import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const dir = path.dirname(fileURLToPath(import.meta.url));
// ENTRY_ROOT: the source tree to render (staging for "current", the branch for "proposed").
// DEP_ROOT: the tree that holds node_modules (always the installed clone).
const entryRoot = process.env.ENTRY_ROOT ?? path.resolve(dir, '../../..');
const depRoot = process.env.DEP_ROOT ?? entryRoot;
const require = createRequire(path.join(depRoot, 'functions/package.json'));
const {build} = require('esbuild');
const customerRequire = createRequire(path.join(depRoot, 'apps/customer/package.json'));
const blurPath = path.join(path.dirname(customerRequire.resolve('expo-blur/package.json')), 'build/BlurView.web.js');
const mocks = dir + '/mocks.ts';
const stub = (p) => path.join(entryRoot, 'apps/customer/test/stubs', p);

const SERVICE = /(firebase|useAuth|useSharedVisit|vehicle-service|job-service|invoice-service|approval-service|catalogue-service|booking-service|visit-intake-service|service-names|active-vehicle|segment-swipe|home-service|paper-service|dev-garage-loader|customer-job-read)$/;

await build({
  entryPoints: [dir + '/entry.tsx'], bundle: true, jsx: 'automatic', outfile: dir + '/preview.js',
  nodePaths: [path.join(depRoot, 'apps/customer/node_modules')], platform: 'browser', format: 'iife',
  define: {global: 'globalThis', 'process.env': '{}', __DEV__: 'false', 'process.env.NODE_ENV': '"production"'},
  loader: {'.js': 'jsx', '.ttf': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl'},
  plugins: [{name: 'aliases', setup(b) {
    b.onLoad({filter: /^blur-web$/, namespace: 'preview'}, () => ({contents: `export {default as BlurView} from ${JSON.stringify(blurPath)}`, resolveDir: depRoot, loader: 'js'}));
    b.onResolve({filter: /^react-native$/}, () => ({path: customerRequire.resolve('react-native-web')}));
    b.onResolve({filter: /^expo-blur$/}, () => ({path: 'blur-web', namespace: 'preview'}));
    b.onResolve({filter: /^expo-image-picker$/}, () => ({path: 'image-picker', namespace: 'preview'}));
    b.onLoad({filter: /^image-picker$/, namespace: 'preview'}, () => ({contents: 'export const launchImageLibraryAsync=()=>{throw new Error("LOCAL PREVIEW ONLY")};export const requestMediaLibraryPermissionsAsync=async()=>({granted:false});', loader: 'js'}));
    b.onResolve({filter: /^expo-router$/}, () => ({path: (dir + '/expo-router-stub.tsx')}));
    b.onResolve({filter: /^expo-crypto$/}, () => ({path: stub('expo-crypto.ts')}));
    b.onResolve({filter: /^react-native-safe-area-context$/}, () => ({path: stub('safe-area.ts')}));
    b.onResolve({filter: /^@autodeck\/ui\/native$/}, () => ({path: stub('ui-native.ts')}));
    b.onResolve({filter: /^\.\/AppBar$/}, () => ({path: stub('app-bar.tsx')}));
    b.onResolve({filter: SERVICE}, () => ({path: mocks}));
  }}],
});
console.log('built', dir + '/preview.js', 'from', entryRoot);
