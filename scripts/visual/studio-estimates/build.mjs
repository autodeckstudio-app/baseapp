import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const dir=path.dirname(fileURLToPath(import.meta.url));const root=path.resolve(dir,'../../..');
const req=createRequire(path.join(root,'functions/package.json'));const {build}=req('esbuild');
const sreq=createRequire(path.join(root,'apps/studio/package.json'));
await build({entryPoints:[dir+'/entry.tsx'],bundle:true,jsx:'automatic',outfile:dir+'/preview.js',nodePaths:[path.join(root,'apps/studio/node_modules')],platform:'browser',format:'iife',
define:{global:'globalThis','process.env':'{}',__DEV__:'false','process.env.NODE_ENV':'"production"'},loader:{'.js':'jsx','.ttf':'dataurl','.png':'dataurl'},
plugins:[{name:'a',setup(b){
b.onResolve({filter:/^react-native$/},()=>({path:sreq.resolve('react-native-web')}));
const stub=(f)=>path.join(root,'apps/customer/test/stubs',f);
const blur=path.join(path.dirname(sreq.resolve('expo-blur/package.json')),'build/BlurView.web.js');
b.onLoad({filter:/^blur-web$/,namespace:'p'},()=>({contents:'export {default as BlurView} from '+JSON.stringify(blur),resolveDir:root,loader:'js'}));
b.onResolve({filter:/^expo-blur$/},()=>({path:'blur-web',namespace:'p'}));
b.onResolve({filter:/^expo-crypto$/},()=>({path:stub('expo-crypto.ts')}));
b.onResolve({filter:/^react-native-safe-area-context$/},()=>({path:stub('safe-area.ts')}));
b.onResolve({filter:/^@autodeck\/ui\/native$/},()=>({path:stub('ui-native.ts')}));
b.onResolve({filter:/^expo-router$/},()=>({path:dir+'/expo-router-stub.tsx'}));
b.onResolve({filter:/(useAuth|visit-intake-service)$/},()=>({path:dir+'/mocks.ts'}));
}}]});console.log('built');
