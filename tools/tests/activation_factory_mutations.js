'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '../..');
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'trth-9e-mutations-'));
const compiler = 'C:/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe';
const factoryPath = 'AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs';
const candidatePath = 'AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs';
const testPath = 'tools/tests/ActivationFactoryAcceptance.cs';
const sources = [
  'AgentServer/AgentServer/Conf.cs',
  'AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs',
  'AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs',
  'AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs',
  'AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs',
  candidatePath,
  'AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs',
  'AgentServer/AgentServer.Structuring.Opcode/OperatorActivationAuthorization.cs',
  factoryPath,
  'AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs',
  'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs',
  'AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs',
  'AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs',
  'AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs',
  'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs',
  'AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs',
  'tools/tests/AuthorizationArgs.cs',
  testPath,
];
const originals = new Map(sources.map(file => [file, fs.readFileSync(path.join(root, file))]));
const factory = originals.get(factoryPath).toString('utf8');
const candidate = originals.get(candidatePath).toString('utf8');
const results = [];

// Increment 24: the compiled test now judges the armed tree against the owner's authorization, and that
// authorization arrives as flags rather than being copied into the source. Every mutation run must hand
// them over, exactly as run_increment9e_acceptance.sh does, or the probe fails closed on absent flags.
function authorizationFlags() {
  const res = spawnSync('node', ['tools/approved_activation_set.js', '--flags'], { cwd: root, encoding: 'utf8' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error('tools/approved_activation_set.js --flags exited ' + res.status);
  const flags = res.stdout.split(/\s+/).filter(Boolean);
  if (!flags.some(f => f.startsWith('--approved-rx=')) || !flags.some(f => f.startsWith('--permitted='))) {
    throw new Error('tools/approved_activation_set.js --flags did not yield the authorization flags');
  }
  return flags;
}
const flags = authorizationFlags();

function replaceOnce(text, oldText, newText) {
  if (oldText.length === 0 || text.split(oldText).length !== 2) {
    throw new Error('Mutation target is not unique: ' + oldText);
  }
  return text.replace(oldText, newText);
}

function execute(command, args, log) {
  const fd = fs.openSync(path.join(output, log), 'wx');
  try {
    const result = spawnSync(command, args, { cwd: root, stdio: ['ignore', fd, fd] });
    if (result.error) throw result.error;
    if (result.signal) throw new Error('Process terminated by ' + result.signal);
    return result.status;
  } finally {
    fs.closeSync(fd);
  }
}

function run(name, replacements, expectedExit, args = []) {
  const inputs = sources.map(file => {
    if (!Object.prototype.hasOwnProperty.call(replacements, file)) return path.join(root, file);
    const target = path.join(output, name + '-' + path.basename(file));
    fs.writeFileSync(target, replacements[file], { flag: 'wx' });
    return target;
  });
  const exe = path.join(output, name + '.exe');
  const compileArgs = ['-nologo', '-target:exe', '-out:' + exe, ...inputs];
  const buildExit = execute(compiler, compileArgs, name + '.build.log');
  if (buildExit !== 0) throw new Error(name + ': compilation failed; not mutation detection');
  const exit = execute(exe, flags.concat(args), name + '.log');
  const text = fs.readFileSync(path.join(output, name + '.log'), 'utf8');
  const passed = (text.match(/^PASS\b/gm) || []).length;
  const failed = (text.match(/^FAIL\b/gm) || []).length;
  const completed = text.includes(expectedExit === 0
    ? '9E GATED ACTIVATION FACTORY ACCEPTANCE PASSED'
    : '9E GATED ACTIVATION FACTORY ACCEPTANCE FAILED:');
  const detected = exit === expectedExit && completed && passed > 0
    && (expectedExit === 0 ? failed === 0 : failed > 0);
  const result = { name, compiler, compileArgs, buildExit, command: exe, args, exit, expectedExit, passed, failed, completed, detected };
  results.push(result);
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  console.log((detected ? 'PASS ' : 'FAIL ') + name + ': build=' + buildExit
    + ', exit=' + exit + ', assertions=' + passed + '/' + failed + ', completed=' + completed);
  if (!detected) throw new Error(name + ': expected control outcome not established');
}

try {
  console.log('Mutation outputs: ' + output);
  run('baseline', {}, 0);
  run('skip-permission', {
    [factoryPath]: replaceOnce(factory, 'if (d.ActivationPermission) continue;', 'continue;'),
  }, 1);
  const missingReason = 'no operator authorization was supplied; the factory never generates one, and an accepted veto is not an authorization';
  run('blank-auth-reason', {
    [factoryPath]: replaceOnce(factory, missingReason, ''),
  }, 1);
  const missingFinding = '\t\t\t\tfindings.Add(new ActivationSetFinding(ActivationFindingCategory.Authorization, AuthorizationRequired,\n'
    + '\t\t\t\t\t"' + missingReason + '",\n\t\t\t\t\tset.ResolverPairs));';
  run('skip-missing-authorization', {
    [factoryPath]: replaceOnce(factory, missingFinding, ''),
  }, 1);
  run('skip-auth-binding', {
    [factoryPath]: replaceOnce(factory, 'findings.AddRange(authorization.Mismatches(set));', 'findings.AddRange(new ActivationSetFinding[0]);'),
  }, 1);
  run('drop-authorization-fingerprint', {
    [factoryPath]: replaceOnce(factory, 'findings.AddRange(authorization.Mismatches(set));',
      'findings.AddRange(authorization.Mismatches(set).Where(f => f.Code != OperatorActivationAuthorization.FingerprintMismatch));'),
  }, 1);
  run('drop-veto-findings', {
    [factoryPath]: replaceOnce(factory, 'new List<ActivationSetFinding>(verdict.Findings)', 'new List<ActivationSetFinding>()'),
  }, 1);
  run('drop-evidence-findings', {
    [factoryPath]: replaceOnce(factory, 'new List<ActivationSetFinding>(verdict.Findings)',
      'new List<ActivationSetFinding>(verdict.Findings.Where(f => f.Category != ActivationFindingCategory.Evidence))'),
  }, 1);
  const extra = replaceOnce(factory, 'new OpcodeRxResolver(true, approved)',
    'new OpcodeRxResolver(true, approved.Concat(new[] { new KeyValuePair<ushort, ushort>(71, 914) }))');
  run('extra-mapping', { [factoryPath]: extra }, 1);
  run('extra-mapping-guard', { [factoryPath]: extra }, 0, ['construction-rejection']);
  run('unchecked-extra-mapping', {
    [factoryPath]: replaceOnce(extra, 'bool exact = count == expected.Count;', 'bool exact = true;'),
  }, 1, ['construction-rejection']);

  const start = candidate.indexOf('\t\tpublic static string MemberIdentity(ProtocolMappingDescriptor d)');
  const end = candidate.indexOf('\t\tinternal static bool SameMember(', start);
  if (start < 0 || end <= start) throw new Error('Cannot locate canonical member method');
  const legacy = '\t\tpublic static string MemberIdentity(ProtocolMappingDescriptor d)\n\t\t{\n'
    + '\t\t\treturn string.Join("|", new[] { d.Process, d.Namespace, ((int)d.Direction).ToString(),\n'
    + '\t\t\t\td.RawWire.ToString(), d.Logical.ToString(), d.PacketName, d.EvidenceRef,\n'
    + '\t\t\t\t((int)d.Evidence).ToString(), ((int)d.Body).ToString(), ((int)d.Collision).ToString(),\n'
    + '\t\t\t\td.ActivationPermission ? "1" : "0" });\n\t\t}\n\n';
  run('legacy-delimiter-boundary', {
    [candidatePath]: replaceOnce(candidate, candidate.slice(start, end), legacy),
  }, 1);
  console.log('MUTATION CONTROLS PASSED: ' + results.length);
} catch (error) {
  console.error('MUTATION CONTROLS FAILED: ' + error.message);
  process.exitCode = 1;
} finally {
  for (const [file, bytes] of originals) {
    if (!fs.readFileSync(path.join(root, file)).equals(bytes)) {
      console.error('MUTATION CONTROLS FAILED: workspace source changed: ' + file);
      process.exitCode = 1;
    }
  }
}
