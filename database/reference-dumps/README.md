# Supplied database reference dumps

These files are source evidence supplied for the R188607 server-emulator investigation. They are reference snapshots, not migrations; do not execute them against a live database without an explicit restore plan.

## Included files

| File | Source schema | Evidence |
|---|---|---|
| `20260923_make_db.sql` | database creation | Creates `tr_game_db` and `tr_game_db_log`, both utf8mb4 / utf8mb4_general_ci. |
| `20260923_tr_game_db_log_utf8mb4.sql` | `tr_game_db_log` | Navicat export dated 2026-09-23 02:08:33; MySQL/MariaDB server version 10.4.28; contains 8 table definitions and no row data in the supplied export. |

## Integrity

- `20260923_make_db.sql`: 157 bytes; SHA-256 `8c438cca5648e00e8c951b353762be6f458fcd0491d79d7a10b1885e5136b513`.
- `20260923_tr_game_db_log_utf8mb4.sql`: 6,480 bytes; SHA-256 `ced6d1670697a365a337c4c01179a7da715714137a3dc5f14b7c80b377b0fae1`.

## Main game database dump status

The supplied `tr_game_db_utf8mb4.sql` attachment was exposed to this workspace only as a Git LFS pointer, not as its SQL payload:

- LFS object SHA-256: `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076`
- Declared object size: 175,143,181 bytes

The SQL contents of `tr_game_db` therefore have **not** been inspected or copied into this commit. Do not treat the pointer metadata as schema evidence. The original large dump must be supplied as accessible SQL bytes or fetched from its LFS object before table/procedure searches can be recorded.

## Use in future investigations

1. Read this directory before requesting schema or procedure definitions from the user.
2. Search the main `tr_game_db` dump first when its payload becomes available.
3. Keep source dumps separate from hand-authored migrations and derived analysis.
4. Cite exact source file, export date, and SHA-256 in investigation reports. Distinguish dump evidence from live database runtime evidence.
5. Never infer absence of a table/procedure from the log database dump; it contains only the `tr_game_db_log` schema.

## Tables in the supplied log schema

- `log_buyitem`
- `log_capsulemachineresult`
- `log_gameroomresult`
- `log_giftitem`
- `log_shoutitem`
- `log_useluckybag`
- `log_usergameresult`
- `log_userloginandlogout`
