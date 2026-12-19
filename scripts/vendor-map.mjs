import {copyFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const directory=new URL('../public/vendor/',import.meta.url);
await mkdir(directory,{recursive:true});
for(const file of ['maplibre-gl.mjs','maplibre-gl-worker.mjs','maplibre-gl-shared.mjs','maplibre-gl.css'])
  await copyFile(new URL('../node_modules/maplibre-gl/dist/'+file,import.meta.url),new URL(file,directory));
await copyFile(new URL('../node_modules/maplibre-gl/LICENSE.txt',import.meta.url),new URL('MAPLIBRE-LICENSE.txt',directory));
console.log('Vendored MapLibre browser modules and license.');
