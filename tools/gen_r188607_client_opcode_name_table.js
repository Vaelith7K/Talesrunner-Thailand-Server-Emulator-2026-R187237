// Generate the R188607-only ProtocolDump wire-name table.
'use strict';
const path=require('path'); const {spawnSync}=require('child_process'); const root=path.resolve(__dirname,'..');
const r=spawnSync(process.execPath,[path.join(__dirname,'gen_client_opcode_name_table.js'),'csv/trgame_unpacked_opcode.csv','tools/trgame_client_opcodes_R188607.tsv'],{cwd:root,stdio:'inherit'});
if(r.error)throw r.error; process.exit(r.status==null?1:r.status);
