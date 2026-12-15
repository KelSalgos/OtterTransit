import {readFileSync,writeFileSync} from 'node:fs';
import {applyCorrections} from './tpf-overrides.mjs';
const [file,config]=process.argv.slice(2);const feed=JSON.parse(readFileSync(file,'utf8'));const rules=JSON.parse(readFileSync(config,'utf8'));applyCorrections(feed,rules);writeFileSync(file,JSON.stringify(feed,null,2)+'\n');console.log('Manual corrections applied:',feed.manualCorrections.applied);
