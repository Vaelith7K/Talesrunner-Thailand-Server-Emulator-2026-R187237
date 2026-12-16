# Task 16 — Full R187237 Outer Opcode Mapping for Compatibility Testing

**Branch:** `work/r187237-room-inner-opcode-compat`  
**Profile:** R187237 only  
**Purpose:** expose every name-matched outer `eServer` opcode route so the owner can test all existing server systems and identify real handler/body gaps.

## What changed

1. `BroadTestMappingSet` now projects every non-identity row in `R187237OpcodeTable.All`:
   - RX: client RawWire → legacy Logical.
   - TX: legacy Logical → client RawWire.
2. The manifest contains **735 name-matched entries**: **102 identity** and **633 reshuffled**. The compatibility-test resolver therefore has **633 RX + 633 TX translations**; identity entries need no rewrite.
3. Both resolver chain guards were removed. They were false positives because each boundary resolver performs exactly one dictionary lookup from the original input and returns immediately. A returned logical/raw value is never looked up again.
4. Duplicate source keys with different targets are still rejected. A full census of the 735 manifest rows found 735 distinct raw keys and 735 distinct logical values, so the full set has no duplicate-key ambiguity.
5. RX, TX, and full-manifest selection default on. An explicit `false` in `settings.ini [Server]` can still disable either direction or restore the narrow approval lists with `EnableBroadSystemMappings`.
6. Generator carry-over validation and acceptance tests now treat output/input overlaps as valid under one-shot resolution.

## Concrete room example

The full RX set includes both rows simultaneously:

| Client raw wire | Legacy logical | Meaning |
|---:|---:|---|
| 958 | 1470 | `eServer_ITEMCUBE_CUBEOPEN_REQ` |
| 1470 | 2042 | `eServer_LEAVE_ROOM_REQ` |

Receiving raw 1470 is looked up once and becomes logical 2042. The fact that 1470 is also the output of the separate 958 mapping does not cause a second lookup.

## Important scope

This opens all **name-matched outer eServer** mappings in the existing manifest. It does not automatically translate Room-inner opcodes (those have their own RoomServer translator), invent mappings absent from the manifest, or prove that all legacy handlers and serializers have matching R187237 body layouts. It is a compatibility-test configuration, not a declaration that every feature is already working.

If a request reaches a handler but the handler reads the wrong body shape, the next fix belongs in that specific handler/serializer. If an opcode is absent from the name-matched table, it remains visible as unmapped and requires separate evidence; no arbitrary fallback is added.

## Required settings

Under `[Server]`, make sure these are enabled for the full-manifest test:

```ini
EnableRxTranslation = true
EnableTxTranslation = true
EnableBroadSystemMappings = true
```

The source defaults now use these values when the keys are absent. Explicit `false` still overrides the defaults.

## Verification status

- Manifest arithmetic and key uniqueness: verified from the checked-in generated table (735 / 102 / 633; no duplicate raw or logical keys).
- One-shot boundary architecture: source-verified; ClientConnection invokes RX once before dispatch and TX once at egress.
- Acceptance coverage: updated for all 633 pairs, output/input overlap, and the 958/1470 room example.
- Generator acceptance suite: wired into the Windows PR build workflow.
- **Build:** Windows PR workflow was queued and retried, but both attempts failed before a runner executed any step (no job steps or logs were produced). This is an Actions runner/infrastructure failure, not a compiler result; no successful build is claimed.
- **Live R187237 client test:** pending. Test create room, enter room, list/ready/control, change map, and leave room; inspect both AgentServer and RoomServer logs. Farm/Public Park remain separate follow-up work.
- **main:** unchanged; changes remain on the work branch and draft PR #1. Do not merge until build and live tests pass.
