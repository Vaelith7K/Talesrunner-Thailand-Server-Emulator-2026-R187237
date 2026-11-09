# Task 11.8 — B-07 Profile Design Options

- **Status:** DESIGN OPTIONS ONLY (read-only). No profile carrier exists in current source. No option is selected.
- **Date:** 2026-11-09
- **Mode:** STRICT READ-ONLY. No implementation or prototype.
- **Owner decision required before any option can be adopted.**

---

## 1. Current source facts (CONFIRMED)

| Fact | Evidence | Consequence |
|---|---|---|
| No `Profile` field on the connection | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` — search for `Profile`/`Version` finds only `ProtocolDump` references (e.g., `:238, :405, :406, :410`) | The connection carries no protocol-profile identity. |
| No `Profile`/`Version` field on `Account` | `AgentServer/AgentServer.Structuring/Account.cs` — search for `Profile`/`Version`/`Protocol` returns no matches | Account does not carry a profile either. |
| `ClientConnection.CurrentAccount` is replaceable | `ClientConnection.cs:61` property; `LoginHandle.cs:109–124` replaces `Client.CurrentAccount = new Account { ... }` | A profile bound to the old Account would be lost unless re-applied at construction. |
| Protocol version is read but not stored | `LoginHandle.cs:302–329`: `short num = reader.ReadLEInt16()` (`:305`); logged at `:321`; `if (num < 1) { ... LoginError(5) ... }` (`:323–328`); never assigned to a field | The only version value available at login is transient. |
| `FB.LoginSuccessInfo.ClientVer` exists but is unused | `AgentServer/FB.LoginSuccessInfo/LoginSuccessInfo.cs:25` (accessor), `:192–218` (builder) — all matches are inside the generated FlatBuffers file | It cannot be assumed to be a usable carrier: origin, availability, and use are unproven. |
| Configuration is static and mutable | `AgentServer/AgentServer/Conf.cs` static fields, e.g., `ProtocolDebug :182`; `useLoginTrafficManager :172` | A static config selection is shared by all connections unless snapshotted. |
| Per-process configs are independent | Agent `Form1.cs:499`; Room `Form1.cs:298`; LBS `Program.cs:57`; Relay `Program.cs:61` | A profile must be propagated across processes or re-derived at each boundary. |
| Account creation happens after auth | `LoginHandle.cs:103–124`; `ClientConnection` constructor creates a pre-auth Account at `:83` | Any profile must handle the pre-auth and post-auth Account objects separately. |

---

## 2. Option A — Authentication/session metadata carrier

**Idea:** Extend an existing authentication/session message (or the login success exchange) to carry a profile identifier, and bind it to the connection at login.

| Criterion | Assessment |
|---|---|
| When profile becomes available | During/after authentication, before the first post-login dispatch. |
| Pre-login packet behavior | Unchanged unless the profile is needed before auth. If needed earlier, this option cannot supply it. |
| Binding to `ClientConnection` | Requires a new connection field populated in `LoginHandle.Handle_LoginSuccess` or `Handle_LoginCheck`. |
| Account replacement during login | Must copy the profile from the pre-auth context into the new `Account` at `LoginHandle.cs:109–124`, or store it on `ClientConnection` (which survives Account replacement). |
| Immutable snapshot semantics | Achievable if the value is copied once and never re-read from config. |
| Concurrent clients with different profiles | Supported per connection, provided the carrier is per-session. |
| Configuration reload | Does not affect already-bound connections if snapshotted; new logins use the new value. |
| Unknown profile behavior | Must be explicitly defined: reject login, fall back to a default, or mark connection unverified. |
| Logging/diagnostics | Can log `profileId` at auth and per dispatch. Existing `ProtocolDump` has no field for it. |
| Failure/rollback | If the carrier is malformed, the login can be rejected before account creation; rollback is clean (no DB write yet). |
| **Risk** | Requires a target-authenticated field whose origin is proven. `FB.LoginSuccessInfo.ClientVer` is **not** proven usable (§1). |
| **Unresolved** | Which message carries it; whether the target client sends it; whether it is trustworthy (client-controlled). |

**Status: HOLD** pending proof of a trustworthy carrier and owner approval.

---

## 3. Option B — Connection-owned profile object

**Idea:** Add an immutable profile object/property to `ClientConnection`, populated from configuration or auth, independent of `Account`.

| Criterion | Assessment |
|---|---|
| When profile becomes available | At connection construction (`ClientConnection.cs:73–...`) or at first packet, depending on source. |
| Pre-login packet behavior | Available before login if sourced from config; unavailable if sourced from auth. |
| Binding to `ClientConnection` | Natural fit: `ClientConnection` outlives Account replacement. |
| Account replacement during login | Unaffected; profile stays on the connection. |
| Immutable snapshot semantics | Achievable: copy the selected profile once into a readonly field. |
| Concurrent clients with different profiles | Supported if each connection creates its own snapshot. |
| Configuration reload | Old connections keep their snapshot; new connections get the new one. |
| Unknown profile behavior | Must define: reject connection, use a default, or mark unverified. |
| Logging/diagnostics | Can log profile at connection open and on unhandled frames. |
| Failure/rollback | Easiest to keep conservative: if profile is unknown, do not apply any mapping. |
| **Risk** | Profile is not derived from the client, so it cannot distinguish two clients behind the same config unless the selector is external. |
| **Unresolved** | How the correct profile is selected for a given client; multi-tenant selection. |

**Status: HOLD** pending owner selection of the profile source and selector.

---

## 4. Option C — Explicit configuration-selected profile

**Idea:** Select one profile for the whole process from `settings.ini` / `Conf`, with no per-connection variation.

| Criterion | Assessment |
|---|---|
| When profile becomes available | At process start, before any connection. |
| Pre-login packet behavior | Same for all clients; can be applied from the first packet. |
| Binding to `ClientConnection` | Not bound per connection; global. |
| Account replacement during login | Unaffected. |
| Immutable snapshot semantics | Only if the config value is copied at startup; otherwise a reload changes behavior mid-session. |
| Concurrent clients with different profiles | **Not supported** — one profile per process. |
| Configuration reload | Dangerous: existing connections may change behavior. Must be defined as "new connections only" or forbidden. |
| Unknown profile behavior | Process can refuse to start or fall back to a default. |
| Logging/diagnostics | Simple: one startup log line. |
| Failure/rollback | Simple: revert the config and restart. |
| **Risk** | Cannot serve mixed client builds; a reload can silently switch a live server. |
| **Unresolved** | Whether the deployment ever needs more than one profile. |

**Status: HOLD** pending owner requirements for multi-version support.

---

## 5. Option D — Account-owned profile

**Idea:** Store the profile on `Account` and re-apply it when a new `Account` is created at login.

| Criterion | Assessment |
|---|---|
| When profile becomes available | Once the new `Account` is constructed (`LoginHandle.cs:109–124`). |
| Pre-login packet behavior | Unavailable for pre-auth packets (no final Account yet). |
| Binding to `ClientConnection` | Indirect, through `CurrentAccount`. |
| Account replacement during login | **Critical:** the replacement at `:109` discards the old Account; the profile must be set in the object initializer or copied immediately after. |
| Immutable snapshot semantics | Requires discipline: `Account` has many mutable fields. |
| Concurrent clients with different profiles | Supported per Account. |
| Configuration reload | Same as Option B if snapshotted. |
| Unknown profile behavior | Must be defined at Account creation. |
| Logging/diagnostics | Can log per Account/user. |
| Failure/rollback | If profile is bad, reject before `TryAdd` (`:124`). |
| **Risk** | Pre-login packets have no profile; Account replacement is an easy place to lose it. |
| **Unresolved** | How to cover pre-login behavior and how to guarantee the initializer sets it. |

**Status: HOLD.**

---

## 6. Option E — Hybrid: connection snapshot from auth metadata + config

**Idea:** Select a profile from a precedence chain (authenticated metadata if proven, else explicit config default), snapshot it immutably on `ClientConnection`, and expose it to inner/Room/Community boundaries through an explicit envelope field where possible.

| Criterion | Assessment |
|---|---|
| When profile becomes available | At connection open (default) and refined at auth (if a trustworthy carrier exists). |
| Pre-login packet behavior | Can use the default profile before auth; switches to the authenticated profile only if the carrier is proven. |
| Binding to `ClientConnection` | Connection-owned snapshot; Account replacement does not lose it. |
| Account replacement during login | Rebind/verify at `:109–124`, but the snapshot lives on the connection. |
| Immutable snapshot semantics | Strong: readonly snapshot after selection. |
| Concurrent clients with different profiles | Supported. |
| Configuration reload | Old snapshots unchanged; new connections use the new default. |
| Unknown profile behavior | Default to "no mapping / conservative behavior" and mark unverified. |
| Logging/diagnostics | Log both selected profile and source (default vs auth). |
| Failure/rollback | If auth profile is malformed, fall back to default and log; if fallback is disallowed, reject login. |
| **Risk** | Complexity; requires an envelope field for Room/Community/LBS; compiled `NetMsg.Room` may block propagation (B-03). |
| **Unresolved** | Whether a trustworthy auth carrier exists; how to propagate across processes; per-recipient copy semantics. |

**Status: HOLD.** This is the most complete option but also the most dependent on unresolved external evidence (B-03, B-05).

---

## 7. Comparison table

| Criterion | A: Auth metadata | B: Connection object | C: Config-only | D: Account-owned | E: Hybrid |
|---|---|---|---|---|---|
| Available pre-login | No | Config-dependent | Yes | No | Yes (default) |
| Survives Account replacement | If on connection | Yes | N/A | Must re-apply | Yes |
| Per-client variation | Yes | Yes (if selector) | No | Yes | Yes |
| Immutable snapshot | Yes | Yes | Only if copied | Discipline-dependent | Yes |
| Config reload safety | Safe if snapshotted | Safe if snapshotted | **Risky** | Safe if snapshotted | Safe if snapshotted |
| Unknown-profile policy | Must define | Must define | Must define | Must define | Conservative default |
| Cross-process propagation | Needs envelope | Needs envelope | Global per process | Needs envelope | Needs envelope (B-03) |
| Depends on `ClientVer` | Possibly (unproven) | No | No | No | Possibly (unproven) |
| Overall evidence readiness | **UNKNOWN** | **Design-ready but unselected** | **Design-ready but limited** | **Design-ready but lossy** | **Most complete, most dependencies** |

---

## 8. Mandatory cautions

1. **`FB.LoginSuccessInfo.ClientVer` is not a proven carrier.** It is a generated accessor (`LoginSuccessInfo.cs:25`) with no usage outside its generated file. Its origin, availability at the server, and trustworthiness are **UNKNOWN**.
2. **The protocol version at `LoginHandle.cs:305` is transient.** It is logged (`:321`) and compared to `< 1` (`:323–328`) but never stored.
3. **Account replacement at `LoginHandle.cs:109` is the loss point.** Any Account-owned option must set the profile inside the object initializer.
4. **No cross-process profile carrier exists.** Room, Community, LBS, and Relay each have their own config; propagation requires an envelope field, which is blocked by the compiled `NetMsg.Room` contract (B-03).
5. **No option may be described as current behavior.** None exists today.

---

## 9. Owner decisions required

1. Which profile source is authoritative: config, authenticated metadata, or a precedence chain?
2. Is multi-version support required concurrently, or is one profile per deployment acceptable?
3. What is the unknown-profile policy: reject, default, or mark unverified?
4. What is the reload policy for live connections?
5. Is cross-process propagation required, and if so, is modifying the envelope permitted?
6. Is `FB.LoginSuccessInfo.ClientVer` admissible, and can its origin be proven?

**No option is selected. B-07 remains CONFIRMED (gap) and HOLD.**
