// Local operator tool. Its temporary wrapper is never deployed as an endpoint.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveToken} from '../node_modules/@tgcloud/cli/src/core/credentials.js';
import {runFunction} from '../node_modules/@tgcloud/cli/src/api/endpoints.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const operation=process.argv[2];
if(!['migrate','configure'].includes(operation))throw new Error('Usage: node scripts/operator.mjs migrate <export.json> | configure');
const sources={};
async function scan(dir){for(const item of await fs.readdir(dir,{withFileTypes:true})){const full=path.join(dir,item.name);if(item.isDirectory())await scan(full);else if(item.name.endsWith('.js'))sources[path.relative(path.join(root,'tgcloud'),full).replaceAll('\\','/').slice(0,-3)]=await fs.readFile(full,'utf8');}}
await scan(path.join(root,'tgcloud'));
sources['endpoints/operator']="export {default} from '../lib/"+operation+".js';";
const input=operation==='migrate'?JSON.parse(await fs.readFile(path.resolve(process.argv[3]),'utf8')):{};
const result=await runFunction(await resolveToken(),'endpoints/operator',sources,input,{});
console.log(JSON.stringify(result.result,null,2));
