const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../..");
const handler = fs.readFileSync(path.join(root, "AgentServer/AgentServer.Packet/EventChannelRenewalR188607Handle.cs"), "utf8");
const connection = fs.readFileSync(path.join(root, "AgentServer/AgentServer.Network.Connection/ClientConnection.cs"), "utf8");

const pairs = [
  [726, 2036],
  [799, 1007],
  [1070, 450],
  [1227, 1237],
  [1579, 927],
  [1797, 748],
  [1811, 1277],
];

for (const [req, ack] of pairs) {
  if (!handler.includes("case " + req + ":")) {
    throw new Error("Capture handler missing request raw opcode " + req);
  }
  if (!handler.includes("case " + req + ": return " + ack + ";")) {
    throw new Error("Expected ACK association missing for request " + req);
  }
}

if (!connection.includes("EventChannelRenewalR188607Handle.Handles(wire)")) {
  throw new Error("ClientConnection raw-wire route missing");
}
if (!connection.includes("EventChannelRenewalR188607Handle.Handle(this, wire, packetReader.Buffer, b)")) {
  throw new Error("ClientConnection capture handler invocation missing");
}
if (!handler.includes("int bodyBytes = Math.Max(0, packetBytes - 3);")) {
  throw new Error("EventChannelRenewal body length must exclude the opcode and trailing sequence byte");
}
if (!handler.includes("connectionId={ConnectionId} session={Session}") ||
    !handler.includes("client.ConnectionId, client.session")) {
  throw new Error("EventChannelRenewal capture must carry connection/session correlation");
}
if (!handler.includes("ackSent=false")) {
  throw new Error("Capture-only/no-ACK behavior must remain explicit until ACK body contracts are verified");
}
if (!handler.includes('R188607DiagnosticLog.Write("EVENT_CHANNEL_RENEWAL_CAPTURED"') ||
    !handler.includes("Math.Min(packetBytes, 256)") ||
    !handler.includes("capturedBytes={8}") ||
    !handler.includes("truncated={9}")) {
  throw new Error("EventChannelRenewal request evidence must be persisted durably with bounded payload hex");
}

console.log("PASS: all 7 R188607 EventChannelRenewal raw requests are routed to capture handler with paired ACK IDs and durable request evidence.");
console.log("INFO: no ACK is emitted; payload contract and Client-acceptable ACK serialization remain pending.");
