# Task28 — R188181 dual-mode capture transport analysis

## Scope and evidence

Analyze the user-provided `R188181_test_click(1).pcapng` together with the supplied R188181 `trgame.exe` and the active R187237 server's checked-in transport implementation.

Capture SHA-256: `7b43747bb52ae0f1e29e515fcf3515f08e09754adcb34b4baab8a286985236df`
Executable SHA-256: `7aa13e0a74141e64b2316e9a41e1f3d8189ccf8082816db94154ef122f71dc54`

The capture contains 5,119 captured frames in one Ethernet interface. Parsed network frames include 4,678 UDP datagrams and 268 TCP segments (other frames include non-IPv4/unsupported traffic). Capture duration is 22.763 seconds (2026-12-07 09:34:30.314–09:34:53.077 UTC).

This is transport analysis only. The file contains the user's test activity for both Friendly Match and Guild War, but it does not contain an external timestamp annotation identifying which individual click/action belongs to which mode. Do not label packets as Friendly Match or Guild War based only on timing/port.

## Observed TCP flows

| Endpoint pair | TCP segments | Payload bytes |
|---|---:|---:|
| 192.168.1.44:58351 ↔ 103.70.7.200:9153 | 68 | 13,327 |
| 192.168.1.44:58353 ↔ 103.70.7.200:9000 | 4 | 20 |
| Other TCP flows | 196 | 33,012 |

The 9153 flow contains 15 client-to-server payload segments and 35 server-to-client payload segments. It is the strongest candidate for the game's Agent TCP channel in this capture, but the application-level command identities remain encrypted/unresolved.

## UDP observations

| Remote endpoint | Local port(s) | Datagrams | Payload bytes |
|---|---|---:|---:|
| 104.29.141.47:19314 | 51967 | 4,467 | 2,841,077 |
| 104.29.141.47:19314 | 53055 | 137 | 76,816 |
| 104.29.141.73:19316 | 53054 | 35 | 3,040 |
| 104.29.141.73:19316 | 62299 | 30 | 2,672 |
| 103.70.7.200:9155 | 9536 | 4 | 50 |

These are observed endpoints and volumes only. The capture alone does not prove which UDP flow belongs to which Guild Match mode or whether the large UDP stream is gameplay, relay, or another service. Do not infer Friendly/War mapping from port numbers.

## Transport framing: corroborated by source

The active R187237 `AgentServer.Network.Connections.ClientConnection` reads a 4-byte little-endian total frame length, then a 4-byte checksum, then the payload at offset 8. When logged in/encrypted, it decrypts the payload and expects the encrypted marker at the end of the frame.

The supplied capture's TCP flow to port 9153 is consistent with this framing:
- Client payload segments with total sizes 33, 12, 33, 12, 20, 12, 16, 65, 16, 13, 12, 12, 20, 12, 12 all begin with a 4-byte little-endian value equal to that segment's size.
- Several server TCP segments have 1,290-byte TCP payloads whose first four bytes do **not** equal 1,290. These are TCP stream chunks, not standalone application frames; they must be reassembled before reading the length prefix. Do not treat each TCP segment as a complete packet.
- Smaller server payloads include examples with matching 4-byte length prefixes (807, 20, 88, 20, 20, 87, 12, 95, etc.).

This corroborates the transport envelope, not the decrypted opcode or Guild Match body.

## Encryption boundary

The checked-in `LocalCommons.Cryptography/Encrypt.cs` shows AES-ECB with no padding for complete 16-byte blocks and XOR with the negotiated XOR key for the final partial block; the encrypted payload appends marker byte `01`. `PacketReader.Decrypt` uses the corresponding `DecryptByte` routine.

The capture does not expose the negotiated AES key and XOR key in plaintext in a way established by this analysis. The 4-byte frame length and checksum are visible, but the inner opcode/body remain encrypted. The R188181 executable's imports include Winsock and the client contains Guild Match symbol strings, but static strings alone do not reveal the callback's field reads.

Therefore no raw Guild Match opcode (including R188181 374/1635/583/2002) has been decoded from this pcapng yet.

## Client executable observations

- PE32+ / x86-64 executable.
- File size: 30,202,728 bytes.
- SHA-256: `7aa13e0a74141e64b2316e9a41e1f3d8189ccf8082816db94154ef122f71dc54`.
- Guild Match strings include `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo`, `eServer_GUILDMATCH_GET_GUILD_INFO_ACK`, `eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK`, `eServer_GUILDMATCH_GET_PARTY_ID_REQ`, `eServer_MAKE_ROOM_REQ`, and `eServer_ENTER_ROOM_GUILDMATCH_REQ`.
- These strings confirm the symbols exist, not their binary packet parsing contracts.

## Consequences for the implementation

1. Keep R187237 as the only active target. Do not copy R188181 wire numbers into the server.
2. Keep the existing R187237 mapping `448 → logical 775` for `MAKE_ROOM_REQ`; this capture does not yet prove that the client reached it.
3. Keep raw R187237 `1642 GET_GUILD_INFO_REQ` as the first unresolved Lobby gate. The capture cannot yet confirm whether it was sent because payload decryption has not been performed.
4. Do not activate speculative `GET_PARTY_ID` RX/TX mappings or invent ACK fields.
5. The next required technical step is to obtain the negotiated session AES/XOR keys from a controlled client-side diagnostic (or capture before encryption/key negotiation) and reassemble the TCP stream by sequence number. Then decrypt complete application frames, extract raw opcodes, and correlate the exact Friendly/War action windows.
6. Once decrypted, build two separate event timelines: Friendly Match and Guild War. Shared lobby/room operations may be compared, but mode-specific requests must remain distinct.

## Validation boundary

- Verified: pcapng block parsing, IPv4/TCP/UDP flow counts, TCP 9153 payload sizes and visible length-prefix behavior, executable PE architecture/size/hash, and source-level transport/encryption routines.
- Not verified: decrypted opcode sequence, which flow belongs to which Guild Match mode, ACK body fields/values, room-create success, or live-client compatibility.
- No server source, opcode map, or serializer was changed by this analysis.
