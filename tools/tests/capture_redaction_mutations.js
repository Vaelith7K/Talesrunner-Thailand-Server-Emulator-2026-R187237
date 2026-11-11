// Task 12 Increment 9J — mutation definitions for the redaction mutation controls.
//
// Usage: node tools/tests/capture_redaction_mutations.js <id> <repoRoot> <outDir>
//
// Each entry rewrites one shipped file into a deliberately broken copy under outDir. The repository
// file is opened read-only and never written: every `from` snippet must match exactly once, or the
// tool exits 2 and the control is reported as not applied (a mutation that silently does nothing
// would let a weak assertion look strong).
//
// On success it prints the lines the bash runner needs:
//   OUT=<absolute path of the mutated copy>
//   ENV=<CAPREDACT_SRC_* variable that points the sink scan at it, or ->
//   COMPILE=yes|no   (yes = the file is compiled by the acceptance suite, so the mutated copy has
//                     to replace it on the csc command line; no = the suite only reads it as text)
'use strict';
const fs = require('fs');
const path = require('path');

const envName = rel => 'CAPREDACT_SRC_' + rel.replace(/[/.]/g, '_');

const MUTATIONS = {
	// The capture ladder wins over the redaction decision: a redacted row then claims bytes it never
	// should have taken, and the payload itself reaches the hex column.
	fullbody_overrides_redaction: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm1_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['int cap = redact ? 0 : ResolveCaptureBytes(live && !unhandled, Conf.ProtocolCaptureFullBody, VerboseDump(), Conf.ProtocolCaptureMaxBytes);',
				'int cap = ResolveCaptureBytes(live && !unhandled, Conf.ProtocolCaptureFullBody || redact, VerboseDump(), Conf.ProtocolCaptureMaxBytes);'],
			['int captured = redact ? 0 : Math.Min(len, cap);', 'int captured = Math.Min(len, cap);'],
			['string hex = redact ? CaptureRedactionPolicy.RedactedBodyMarker : Hex(body, cap);', 'string hex = Hex(body, cap);'],
		],
	},
	// The verbose marker file reopens a withheld body.
	verbose_overrides_redaction: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm2_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['int cap = redact ? 0 : ResolveCaptureBytes(live && !unhandled, Conf.ProtocolCaptureFullBody, VerboseDump(), Conf.ProtocolCaptureMaxBytes);',
				'int cap = (redact && !VerboseDump()) ? 0 : ResolveCaptureBytes(live && !unhandled, true, VerboseDump(), Conf.ProtocolCaptureMaxBytes);'],
			['int captured = redact ? 0 : Math.Min(len, cap);', 'int captured = (redact && !VerboseDump()) ? 0 : Math.Min(len, cap);'],
			['string hex = redact ? CaptureRedactionPolicy.RedactedBodyMarker : Hex(body, cap);',
				'string hex = (redact && !VerboseDump()) ? CaptureRedactionPolicy.RedactedBodyMarker : Hex(body, cap);'],
		],
	},
	// Redaction keyed on the resolved NAME only: a wire the name table does not describe is treated
	// as harmless, which is the lookup-failure escape the spec forbids.
	redaction_keyed_on_name_only: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm3_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['bool redact = CaptureRedactionPolicy.IsSensitive(wire, logical)',
				'bool redact = rawName.Name.Contains("LOGIN")'],
			['|| CaptureRedactionPolicy.IsUnclassifiable(rawName.Name != "?", logicalName.Name != "?");', ';'],
		],
	},
	// Rule 9 (unclassifiable => withhold) removed.
	unclassifiable_dropped: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm4_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['bool redact = CaptureRedactionPolicy.IsSensitive(wire, logical)', 'bool redact = CaptureRedactionPolicy.IsSensitiveNumber(wire)'],
			['|| CaptureRedactionPolicy.IsUnclassifiable(rawName.Name != "?", logicalName.Name != "?");', '|| CaptureRedactionPolicy.IsSensitiveNumber(logical);'],
		],
	},
	// The egress path is exempted from the decision.
	tx_skips_redaction: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm5_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['bool redact = CaptureRedactionPolicy.IsSensitive(wire, logical)',
				'bool redact = dir != "S->C" && CaptureRedactionPolicy.IsSensitive(wire, logical)'],
			['|| CaptureRedactionPolicy.IsUnclassifiable(rawName.Name != "?", logicalName.Name != "?");',
				'|| (dir != "S->C" && CaptureRedactionPolicy.IsUnclassifiable(rawName.Name != "?", logicalName.Name != "?"));'],
		],
	},
	// Only ONE numeric basis consulted: a resolver remap moves the packet out of the set again.
	single_basis_classification: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm6_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['bool redact = CaptureRedactionPolicy.IsSensitive(wire, logical)', 'bool redact = CaptureRedactionPolicy.IsSensitiveNumber(logical)'],
		],
	},
	// The not-recorded token is dropped from a redacted row, so the withheld frame's first two bytes
	// are published as an "inner opcode".
	inner_bytes_leak: {
		file: 'AgentServer/AgentServer.Network/ProtocolDump.cs',
		out: 'm7_protocol_dump.cs',
		compile: 'yes',
		edits: [
			['string inner = !redact && body != null && body.Length >= 4 ?',
				'string inner = body != null && body.Length >= 4 ?'],
		],
	},
	// The classifier answers "not sensitive" for everything: the whole instrument reverts.
	policy_redacts_nothing: {
		file: 'AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs',
		out: 'm8_policy.cs',
		compile: 'yes',
		edits: [
			['return Sensitive.Contains(rawWire) || Sensitive.Contains(logical);', 'return false;'],
		],
	},
	// The login handler goes back to dumping the credential frame.
	loginhandle_raw_logging_returns: {
		file: 'AgentServer/AgentServer.Packet/LoginHandle.cs',
		out: 'm9_login_handle.cs',
		compile: 'no',
		edits: [
			['Log.Information("Login frame bytes={0} redacted=yes", raw.Length);',
				'Log.Information("Login frame bytes={0} {1}", raw.Length, BitConverter.ToString(raw));'],
		],
	},
	// The login handler goes back to naming the account and its password candidates.
	loginhandle_account_and_candidates_return: {
		file: 'AgentServer/AgentServer.Packet/LoginHandle.cs',
		out: 'm10_login_handle.cs',
		compile: 'no',
		edits: [
			['Log.Information("LoginCheck user:{0} pwEnc:{1} candidates:{2} remain:{3} ok:{4}", CaptureRedactionPolicy.RedactAccount(text), length, candidates.Count, reader.Remaining, flag);',
				'Log.Information("LoginCheck user:{0} pwEnc:{1} candidates:{2} remain:{3} ok:{4}", text, length, string.Join("|", candidates), reader.Remaining, flag);'],
		],
	},
	// The dispatch sink goes back to hex-dumping the auth frame on the LOGIN_REQ literal only.
	clientconnection_auth_hex_returns: {
		file: 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs',
		out: 'm11_client_connection.cs',
		compile: 'no',
		edits: [
			['if (Conf.ProtocolDebug && CaptureRedactionPolicy.IsSensitive(wire, num))', 'if (Conf.ProtocolDebug && wire == 1)'],
			['Log.Warning("RX auth-frame raw={0} logical={1} bytes={2} redacted=yes", wire, num, data.Length);',
				'Log.Warning("LOGIN_REQ hex {0}", BitConverter.ToString(data, 0, Math.Min(data.Length, 96)));'],
		],
	},
	// The catch-all sink stops asking the single-basis question and dumps every failed buffer.
	clientconnection_catchall_ungated: {
		file: 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs',
		out: 'm12_client_connection.cs',
		compile: 'no',
		edits: [
			['bool dumpable = CaptureRedactionPolicy.IsSafeToDumpSingleBasis(num);', 'bool dumpable = true;'],
		],
	},
	// The framing-error sinks go back to printing the raw receive buffer.
	iconnection_buffer_dump_returns: {
		file: 'AgentServer/LocalCommons.Network/IConnection.cs',
		out: 'm13_iconnection.cs',
		compile: 'no',
		edits: [
			['Log.Error("Packet Length Error: offset: {0}, length: {1}, ip,:{2}, bytes={3} buffer={4}", num2, num, m_Address, packetReader.Buffer.Length, AgentServer.Network.CaptureRedactionPolicy.RedactedBodyMarker);',
				'Log.Error("Packet Length Error: offset: {0}, length: {1}, ip,:{2}, buffer:{3}", num2, num, m_Address, Utility.ByteArrayToString(packetReader.Buffer));'],
		],
	},
	// The ACK emitter goes back to naming the account in the clear.
	auth_ack_account_returns: {
		file: 'AgentServer/AgentServer.Packet.Send/LOGIN_AUTH_ACK_THAI.cs',
		out: 'm14_login_auth_ack.cs',
		compile: 'no',
		edits: [
			['CaptureRedactionPolicy.RedactAccount(UserID)', 'UserID'],
		],
	},
	// The intake publishes the payload text and per-row digests again.
	intake_publishes_payload: {
		file: 'tools/capture_intake.js',
		out: 'm15_capture_intake.js',
		compile: 'no',
		intake: 'yes',
		edits: [['for (const f of PAYLOAD_FIELDS) delete o[f];', 'for (const f of []) delete o[f];']],
	},
	// The intake invents a redaction state for a v4 row that never recorded one.
	intake_infers_missing_state: {
		file: 'tools/capture_intake.js',
		out: 'm16_capture_intake.js',
		compile: 'no',
		intake: 'yes',
		edits: [["else if (v === '') issue(rec, 'redacted_state_missing_v4');", "else if (v === '') rec.redacted = 'false';"]],
	},
	// The intake treats a withheld body as an ordinary short capture.
	intake_redacted_counts_as_captured: {
		file: 'tools/capture_intake.js',
		out: 'm17_capture_intake.js',
		compile: 'no',
		intake: 'yes',
		edits: [
			["rec.body_status = hexObj.redacted ? 'redacted'", "rec.body_status = hexObj.redacted ? 'present'"],
		],
	},
	// ---- the sibling servers (section J) -------------------------------------------------------
	// The relay's UDP intercept file starts hex-dumping every client datagram again.
	relay_intercept_hex_returns: {
		file: 'RelayServer/RelayServer.Network/UdpIntercept.cs',
		out: 'm18_udp_intercept.cs',
		compile: 'no',
		edits: [
			['string hex = len > 0 ? RedactedBody : "-";',
				'string hex = len > 0 ? BitConverter.ToString(data, 0, Math.Min(len, 64)) : "-";'],
		],
	},
	// The community intercept file starts hex-dumping the community login stream again.
	cm_intercept_hex_returns: {
		file: 'CommunityAgentServer/CommunityAgentServer.Network/CmIntercept.cs',
		out: 'm19_cm_intercept.cs',
		compile: 'no',
		edits: [
			['string hex = len > 0 ? RedactedBody : "-";',
				'string hex = len > 0 ? BitConverter.ToString(data, 0, Math.Min(len, 96)) : "-";'],
		],
	},
	// One of the five copied receive loops goes back to printing the buffer it could not frame.
	sibling_framing_hex_returns: {
		file: 'RoomServer/LocalCommons.Network/IConnection.cs',
		out: 'm20_room_iconnection.cs',
		compile: 'no',
		edits: [
			['Log.Error("Packet Length Error: offset: {0}, length: {1}, ip,:{2}, bytes={3} buffer={4} redacted=yes", num2, num, m_Address, packetReader.Buffer.Length, "REDACTED");',
				'Log.Error("Packet Length Error: offset: {0}, length: {1}, ip,:{2}, buffer:{3},", num2, num, m_Address, Utility.ByteArrayToString(packetReader.Buffer));'],
		],
	},
	// The relay prints the bytes of every datagram it cannot identify.
	relay_unknown_packet_hex_returns: {
		file: 'RelayServer/RelayServer.Network.Connection/ClientConnection.cs',
		out: 'm21_relay_connection.cs',
		compile: 'no',
		edits: [
			['Log.Information("Unknown UDP Packet: bytes={0}, ip:{1}, body=REDACTED, redacted=yes", data == null ? 0 : data.Length, iPEndPoint == null ? "?" : iPEndPoint.Address.ToString());',
				'Log.Information("Unknown UDP Packet:{0}, ip:{1}", Utility.ByteArrayToString(data), iPEndPoint == null ? "?" : iPEndPoint.Address.ToString());'],
		],
	},
	// The load balancer puts the pre-login hash-check frame back into its log.
	lb_hashcheck_blob_returns: {
		file: 'LoadBalanceServer/LoadBalanceServer.Network.Conn/ClientConnection.cs',
		out: 'm22_lb_connection.cs',
		compile: 'no',
		edits: [
			['Log.Information("Unhandle opcode: {0} bytes={1}, ip:{2} redacted=yes", opcode, packetReader.Buffer.Length, this);',
				'Log.Information("Unhandle opcode: {0} bytes={1}, ip:{2} {3}", opcode, packetReader.Buffer.Length, this, Utility.ByteArrayToString(packetReader.Buffer));'],
		],
	},
	// A brand-new dump site in a file that had none: this is the control that proves the inventory
	// check itself is load-bearing, because no pinned format string changes.
	byte_dump_site_added_elsewhere: {
		file: 'CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs',
		out: 'm23_cm_common_handle.cs',
		compile: 'no',
		edits: [
			['Log.Error("Handle_0x06 Error:{0} bytes={1} redacted=yes", ex.Message, reader.Buffer.Length);',
				'Log.Error("Handle_0x06 Error:{0} bytes={1} redacted=yes", ex.Message, reader.Buffer.Length); Log.Error("Handle_0x06 buffer: {0}", Utility.ByteArrayToString(reader.Buffer));'],
		],
	},
};

function main() {
	const id = process.argv[2];
	const repoRoot = process.argv[3];
	const outDir = process.argv[4];
	const spec = MUTATIONS[id];
	if (!spec) {
		console.error('UNKNOWN_MUTATION ' + id + ' (known: ' + Object.keys(MUTATIONS).join(', ') + ')');
		process.exit(3);
	}
	const src = fs.readFileSync(path.join(repoRoot, spec.file), 'utf8');
	let text = src;
	for (const [from, to] of spec.edits) {
		const count = text.split(from).length - 1;
		if (count !== 1) {
			console.error('PATCH_NOT_APPLIED ' + id + ' :: anchor found ' + count + ' time(s): ' + from.slice(0, 90));
			process.exit(2);
		}
		text = text.replace(from, to);
	}
	if (text === src) {
		console.error('PATCH_NOT_APPLIED ' + id + ' :: no textual change produced');
		process.exit(2);
	}
	fs.mkdirSync(outDir, { recursive: true });
	const out = path.resolve(outDir, spec.out);
	fs.writeFileSync(out, text, 'utf8');
	console.log('OUT=' + out);
	console.log('FILE=' + spec.file);
	console.log('ENV=' + (spec.intake ? '-' : envName(spec.file)));
	console.log('COMPILE=' + spec.compile);
	console.log('INTAKE=' + (spec.intake === 'yes' ? 'yes' : 'no'));
}

if (require.main === module)
{
	main();
}
module.exports = MUTATIONS;
