'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const targets = [
  'LoadBalanceServer/LoadBalanceServer/Program.cs',
  'CommunityAgentServer/CommunityAgentServer/Program.cs',
  'RelayServer/RelayServer/Program.cs',
  'RoomServer/RoomServer/Form1.cs'
];

for (const relative of targets) {
  const source = fs.readFileSync(path.join(root, relative), 'utf8');
  assert.match(source, /if\s*\(\s*!Boot\(\)\s*\)\s*\{\s*return;\s*\}/,
    relative + ' must stop startup when Boot() fails');
}
console.log('Startup Boot guard checks passed: ' + targets.length + '/' + targets.length);
