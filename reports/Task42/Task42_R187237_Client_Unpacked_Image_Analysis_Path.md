# Task 42 — R187237 Client Unpacked-Image Analysis Path

**Scope:** Read-only investigation of the existing TRUnpacker implementation and the client evidence gap recorded in Tasks 22 and 24.

## New finding: TRUnpacker already produces the required analysis candidate

The public `arstacth/TRUnpacker` source identifies its target as the TalesRunner TARA packer. Its unpack routine:
1. launches a temporary copy of the packed executable;
2. waits for the unpacked process mapping;
3. reads the complete virtual image from the live process;
4. verifies that the TARA magic is no longer present;
5. parses the resulting virtual PE image;
6. discovers and rebuilds the import table;
7. writes a runnable `*_unpacked.exe` beside the input.

This is materially different from extracting the opcode CSV. The CSV contains opcode names and body-width descriptors; it is not an executable code image. The TRUnpacker output is the next artifact to inspect for the GuildMatch callback.

The tool's default mode also applies XIGNCODE/offline patches. For a forensic copy intended only for static protocol analysis, use a separate copy and the `--no-xigncode` option so the analysis artifact does not additionally apply those optional detection patches. Do not overwrite the user's original executable.

## Correct next analysis sequence

1. Preserve the original R187237 `trgame.exe` unchanged and record its SHA-256.
2. If an unpacked output already exists, record its size, timestamp, and SHA-256; do not unpack again unnecessarily.
3. Open the unpacked PE in Ghidra (or another x64 disassembler) and let auto-analysis complete.
4. Search for the exact ASCII string `eServer_GUILDMATCH_GET_GUILD_INFO_ACK onRecvGuildMatchGetGuildInfo (%d)(%d)`.
5. Follow all cross-references to the logging call, then identify the containing function and its caller/callee chain.
6. Recover the raw-646 parser's exact read offsets, widths, signedness, branch predicates, and any follow-up request/UI calls.
7. Repeat for the failed-ACK callback string and then the room-entry callbacks for raw 91 / raw 1936 / raw 1272 and inner 669, only as needed to explain the visible waiting state.

The original file offset `0x00E112A0` from Task22 belongs to the original executable and must not be blindly reused as an offset or RVA in the rebuilt PE. Locate the string by its contents in the unpacked image and use the new image's xref.

## Safety and interpretation boundaries

- Do not patch ACK 646 based on the two `b4` descriptors alone.
- Do not assume the generic `eGuildMatchType / eFailedReason` diagnostic string identifies the two fields without the callback instructions.
- Do not use a memory dump from a different client build.
- Keep XIGNCODE patching out of the analysis artifact when possible; the callback under study is protocol/UI logic, not anti-cheat behavior.
- A successful Ghidra disassembly/xref is static evidence. Runtime capture is still needed to prove the exact callback path is reached in the observed session.

## Current status

This task changes no server code and no opcode mappings. It identifies a concrete artifact path using the already-used TRUnpacker project. The remaining prerequisite is to confirm whether the matching R187237 `trgame_unpacked.exe` is present and obtain the callback's xref/disassembly from that exact file.

No C# build, Node test, or client runtime acceptance is claimed.
