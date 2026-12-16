# Task66 — R187237 GuildMatch Accept Dialog Yes/No Status Branches

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive result

The Client's `GUILD_MATCH_UI::CGuildMatchAcceptDlg::onButtonEventNotify` function at `0x141021730` distinguishes UI button labels **Yes** and **No** before invoking GuildMatch status senders:

- The Yes branch invokes `0x141021410`, whose first GuildMatch action call sends Status 1. That helper then performs Status 2 operations over party/list entries.
- The No branch compares against the literal `"No"` and directly invokes `0x14068F2D0` with Status 2 and the selected item's qword at `+0x30`.

This is direct UI evidence for Status 1 on the Yes path and Status 2 on the No path in this Accept dialog. It does not prove that Status 2 means reject in every other caller/context, because Status 2 is also used in list/collection loops.

## 1. Yes branch

At `0x141021730`, the handler stores the incoming button event value from `r8d` in `esi`.

For `esi == 3`:

1. It reads the dialog's button text.
2. It compares that text against the Client literal `"Yes"` at `0x141b510c8`.
3. If the text is Yes, it calls `0x141021410` at `0x1410217CE`.
4. `0x141021410` sends Status 1 at `0x141021451`, with qword `[rbx+0x98]` as the caller-supplied ID.
5. The same helper then iterates Party/list entries and sends Status 2 for qwords at entry `+0x30`.

Thus the Yes button selects the Status 1 helper path, followed by Status 2 collection operations.

## 2. No branch

For `esi == 2`:

1. The handler reads the dialog's button text.
2. It compares that text against the Client literal `"No"` at `0x141b510d8`.
3. If the text is No, it checks dialog/list state and resolves the selected item.
4. At `0x141021833`, it loads qword `[selectedItem+0x30]` into `r8`.
5. At `0x14102183C`, it sets `edx = 2`.
6. At `0x14102183F`, it calls `0x14068F2D0`.

Thus the No button directly invokes Status 2 for the selected Party/list item.

## 3. Semantic boundary

Supported:

- Status 1 is the action sent on the Accept dialog's Yes branch.
- Status 2 is sent on the Accept dialog's No branch for the selected item.
- Status 2 is also used by the Status 1 helper when it iterates Party/list entries.

Not established:

- A universal meaning for Status 2 outside this dialog.
- The exact server-side state transition associated with each packet.
- The backend transition associated with Status 0 (Task67 identifies its ApplyBtn/TeamList UI path).
- Whether the caller-supplied PartyID and manager-held PartyID are equal.

The safest interpretation is to name these as **Yes-path Status 1** and **No-path Status 2** in the protocol model, rather than globally renaming the numeric statuses to ACCEPT/REJECT.

## 4. Server decision

Do not enable raw 1469 yet. The body is confirmed as Int16 Status + Int64 caller-supplied PartyID for this helper, but the Server still needs to model the selected Party and manager Party as distinct ID sources and implement the matching state transitions. Status 0's UI path is identified by Task67 as ApplyBtn/TeamList; its backend transition remains unresolved.

## Validation

Static disassembly of the uploaded R187237 Client binary. No live Client test, C# build, Node test execution, or successful GitHub Actions run is claimed.
