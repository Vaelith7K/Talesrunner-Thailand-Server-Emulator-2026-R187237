# R188607 Client — System Inventory (Client-first)

- Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch audited: `work/r187237-room-inner-opcode-compat`
- Client target: **R188607**
- Client artifact: `trgame_unpacked(1).exe`
- Size: `50,590,720` bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- PE: PE32+ / x86-64, image base `0x140000000`
- Opcode inventory: `csv/trgame_unpacked_opcode.csv` — 2,457 unique names / opcode values: 1,879 Agent outer (`eServer_`), 556 Room inner (`eRoom_`), and 22 relay/UDP/other entries.
- Comparison artifact only: R187237 `trgame_unpacked.exe`, 49,935,360 bytes, SHA-256 `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`. Do not merge its opcode numbers or layouts into R188607.

## Purpose and evidence rules

This is the master inventory of systems exposed by the R188607 Client. It is a **system catalogue**, not a claim that every Server handler is already implemented or that every packet body has been reverse-engineered.

Evidence sources used for this inventory:
1. The exact R188607 executable and its embedded ASCII symbols, GUI/resource paths, class/method names, and protocol labels.
2. The R188607 opcode CSV and its namespace-specific names.
3. Existing disassembly reports for MyRoom, StatSystem, and GuildMatch.
4. Existing source tree only for identifying current implementation candidates; Server support must be audited separately per packet path.

Status labels:
- **Inventory-confirmed** — system is named by Client resources, symbols, or packet families.
- **Protocol-audited (partial)** — at least one Client serializer/receiver path has been disassembled; this does not certify the entire system.
- **Needs full trace** — request serializer, receive dispatcher, ACK body, state changes, and failure paths still need a complete pass.
- **Runtime proof required** — static analysis alone cannot prove end-to-end compatibility.

## A. Platform, connection, and account

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 1 | Client startup, local settings, UI bootstrap | startup/configuration classes, GUI roots, local settings strings | Inventory-confirmed; full startup dependency trace pending |
| 2 | Login and authentication | `SNDA_LOGIN`, `LOGIN_AUTH`, `LOGIN_OK/FAILED`, login request/ACK symbols | Needs full trace |
| 3 | Second password / account protection | `SECOND_PASSWORD`, `CHECK_CONFIRMATION_PASSWORD`, `CHECK_INSTANCE_PASSWORD` | Needs full trace |
| 4 | Server selection, load balancing, wait-login | `CHANNEL_INFO`, `INSERT_WAIT_LOGIN_USER_INFO`, `CLoadBalanceClient` | Needs full trace |
| 5 | Agent TCP network and packet dispatch | `CNetClientManager`, `CTRNetEventHandler`, `processRecvPacket` | Needs full trace |
| 6 | Community service | `CCommunityClient`, `eCommunityProtocol_*`, friend/guild/family/community callbacks | Separate protocol namespace; needs full trace |
| 7 | Relay / P2P / UDP | `eRelayServer_*`, `eUDPProtocol_*`, UDP client manager, ping/tick/sync | Separate transport; needs full trace |
| 8 | Client integrity / anti-cheat | XIGNCODE, XTrap, NProtect, AhnHackShield, EOS anti-cheat, hash checks | Inventory-confirmed; security protocol audit separate |
| 9 | Session keepalive and synchronization | ping, tick, connection-confirm, live-message and statistics families | Needs full trace |
| 10 | Error, disconnect, report, and abuse protection | disconnect, accusation, hacking suspicion, report system | Needs full trace |

## B. Lobby, player identity, and character

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 11 | Lobby and lobby navigation | `gui/lobby`, lobby quest and lobby UI classes | Needs full trace |
| 12 | Channel / season channel / event channel | `CHANNEL_INFO`, `SEASON_CHANNEL`, `EVENT_CHANNEL`, Frontier channel | Needs full trace |
| 13 | Player profile and account information | `GET_USER_INFO`, `USER_INFO`, nickname, level, point and membership queries | Needs full trace |
| 14 | Avatar / character base data | `GET_AVATAR`, `GET_ANIMAL_AVATAR`, character attribute packets | Needs full trace |
| 15 | MyRoom entry and state | `MYROOM_REQ/ACK`, `_onRecvMyRoomProtocol`, `CTRMyroomDlg`, `gui/myroom` | Protocol-audited (partial); priority regression area |
| 16 | Save Character Setting | `requestSaveCharacterSetting`, Real/Costume transform maps and diff vector | Protocol-audited (serializer structure); semantics and full round trip need closure |
| 17 | Costume Mode / Real and Costume equipment | Costume transform map, `COSTUME_TRANSFORM_AREA`, Costume UI/resources | Protocol-audited (partial); needs state-transition and ACK trace |
| 18 | Avatar lock | `AVATAR_LOCK_LOAD/SAVE`, `requestAvatarLockSave` | Needs full trace |
| 19 | Avatar dye / lens dyeing | `ITEM_DYEING`, `LENS_DYEING`, Dye System UI | Needs full trace |
| 20 | Character Stat System / stat pages | `STAT_SYSTEM_MYINFO`, SavePage, SetPageNum, SaveTitle, Reset, Confirm | Protocol-audited (partial); known serializers and status ACK parser |
| 21 | Character titles, emblems, and profile display | `LEAGUE_STATUS`, `EMBLEM_*`, UserTitle resources | Needs full trace |
| 22 | Motion slots / quick slots | `MOTION_QUICKSLOT`, MotionSlot UI | Needs full trace |
| 23 | Active equipment, assist items, and character bonuses | `GET_ACTIVE_FUNC_ITEM`, special assist, active-item timeout, room relay | Needs full trace |
| 24 | Character progression / level / EXP / points | `LEVEL_UP`, `GET_EXP`, `USERPOINT`, `TEAM_POINT` | Needs full trace |

## C. Inventory, commerce, and item lifecycle

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 25 | Item inventory and item detail | `GET_ITEM`, `GET_AVATAR_ITEM`, item list/detail and expiration symbols | Needs full trace |
| 26 | Equip / unequip / item on-off / use item | `ITEM_ONOFF`, `USE_ITEM`, `TRANSFORM_ITEM`, room item state updates | Needs full trace; keep separate from MyRoom |
| 27 | Main Shop and catalog | `SHOP_*`, `CTRShopManager`, `gui/shop` | Needs full trace |
| 28 | Select Shop / renewal shop | `SELECT_SHOP`, renewal shop resources and managers | Needs full trace |
| 29 | Gift, coupon, cash, mileage, and billing | gift send/receive, coupon, cash point, contents mileage, billing error | Needs full trace |
| 30 | Storage / item keeping | `STORAGE_*`, save/receive/gift/expire item, storage UI | Needs full trace |
| 31 | Auction | `AUCTION_*`, auction registration, tender, history, schedule | Needs full trace |
| 32 | Item trading / exchange systems | `ITEM_TRADING`, `EXCHANGE_SYSTEM`, stock exchange, trade post | Needs full trace |
| 33 | General Store / event shops | `GeneralStore_*`, Capybara Shop, premium/Arin shop | Needs full trace |
| 34 | Item manufacture / crafting / combination shop | `ITEM_MANUFACTURE`, `COMBINATION_SHOP`, MapCraft and crafting requests | Needs full trace |
| 35 | Alchemist / mix / disjoint / enchant | `ALCHEMIST_*`, `ENCHANT_SYSTEM`, `CTRNewAlchemistManager` | Needs full trace |
| 36 | Strengthen / reinforce / purify / slot upgrades | `STRENGTHEN_*` | Needs full trace |
| 37 | Item Cube / capsule / gacha / card pack / lottery | `ITEMCUBE_*`, `CAPSULE_MACHINE_*`, cardpack, lottery | Needs full trace |
| 38 | Free Pass / membership / PC Room | `FREE_PASS`, membership item, PC Room item/user | Needs full trace |

## D. Social and community

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 39 | Friends and friend requests | `eCommunityProtocol_*` friend/check/accept/decline/online callbacks | Separate Community protocol; needs full trace |
| 40 | Chat, whisper, group chat, and messenger | Community message protocols, `CMessengerTabManager`, `CTRChattingDialog` | Separate Community protocol; needs full trace |
| 41 | Mailbox / message box | `MESSAGE_*`, mailbox and gift-message UI | Needs full trace |
| 42 | Guild profile, members, rank, and skills | guild Community protocol, guild info, skill update, grade/title | Needs full trace |
| 43 | Guild missions, guild plant, workshop, and guild farm | `GUILD_MISSION`, `GUILD_PLANT`, guild workshop/farm classes | Needs full trace |
| 44 | GuildMatch / Guild War | `GUILDMATCH_*`, `GUILD_MATCH_UI`, occupation/party room symbols | Protocol-audited (partial); several request/ACK paths remain |
| 45 | Family | `FAMILY_*`, Community family protocol | Needs full trace |
| 46 | Couple / wedding / divorce | `COUPLE_*`, `WEDDING_*`, Couple System class | Needs full trace |
| 47 | Party / party search / party support | `PARTY_SYSTEM`, party invite and search, community join-me | Needs full trace |
| 48 | Blocking, accusation, user report, moderation | block, accuse, report, hacking suspicion families | Needs full trace |

## E. Missions, progression, collections, and attendance

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 49 | Mission framework and mission schedules | `MISSION_*`, `MISSION_SCHEDULE`, mission managers | Needs full trace |
| 50 | Daily / one-day / optional / graded missions | `ONEDAY_MISSION`, `OPTIONAL_MISSION`, `GRADED_OPTIONAL_MISSION` | Needs full trace |
| 51 | Quest and quest interrogation | `QUEST_*`, `QUEST_INTERROGATION_*` | Needs full trace |
| 52 | Collection / collection helper | `COLLECTION_MISSION`, `COLLECTION_HELPER_MISSION`, collection renewal manager | Needs full trace |
| 53 | Archives / artifact collection | `ARCHIVES_*`, `ARCHIVE_ARTIFACT` | Needs full trace |
| 54 | Emblem and achievement progression | `EMBLEM_*`, emblem manager and mission/reward UI | Needs full trace |
| 55 | Attendance / renewal attendance | `ATTENDANCE_*`, `NEW_ATTENDANCE_*`, attendance renewal manager | Needs full trace |
| 56 | Tutorial / tutorial channel | `TUTORIAL_*`, tutorial UI and room update packets | Needs full trace |
| 57 | Newbie / returner / comeback rewards | `NEWBIE_RETURNER`, comeback resources | Needs full trace |
| 58 | Season pass / free pass / seasonal progression | `NEW_SEASON`, season channel, Free Pass and reward paths | Needs full trace |

## F. Events, boards, and mini-games

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 59 | Event Channel framework | `EVENT_CHANNEL`, event channel renewal manager and event UI resources | Needs full trace |
| 60 | Anniversary / event object interaction | `ANNIVERSARY_*`, object action and reward paths | Needs full trace |
| 61 | Competition Event / point gathering / team contribution | `COMPETITION_EVENT_*`, point gathering and reward families | Needs full trace |
| 62 | Rainbow League | `RAINBOWLEAGUE_*` | Needs full trace |
| 63 | Frontier / school battle / sports / Olympic events | Frontier channel, School Battle, sports and Piero Olympic families | Needs full trace |
| 64 | Ticket Scramble / Bingo / GUG / Balance Game / WhoIAm | corresponding event protocol families and UI classes | Needs full trace |
| 65 | Private Puzzle / PPBoard / Tales Marble / Dice Board | `PRIVATE_PUZZLE*`, PPBoard, `TALES_MARBLE`, Dice Board | Needs full trace |
| 66 | Quiz / Memory / Flashcard / Telepathy / Typing mini-games | Room and Agent protocol families for QuizQuiz, Memory Game, Flashcard, Telepathy, TypeingRun | Needs full trace |
| 67 | Event item exchange / event rewards / random boxes | `EVENT_ITEM`, exchange event, random box, lottery and reward flows | Needs full trace |
| 68 | Event auction / gacha / seasonal content | auction event, capsule, seasonal GUI/resource directories | Needs full trace |
| 69 | Talesbook / Fairy Tale Book | `TalesBook`, `TalesBookEdit`, `SetTalesBook`, Fairy Tale Book packet families and related UI/resources | Needs full trace; keep distinct from generic item on/off and MyRoom |

## G. Rooms, gameplay, and game modes

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 70 | Room list, create, join, leave, and room options | `MAKE_ROOM`, `ENTER_ROOM`, `LEAVE_ROOM`, `ROOM_OPTION`, room-list families | Needs full trace |
| 71 | Room user state, avatar sync, ready, loading, and start | `NEW_ROOM_USER`, `UPDATE_AVATAR`, loading/start/ready and user-state packets | Needs full trace |
| 72 | Room item / assist / active-item synchronization | `UPDATE_ITEM_ONOFF`, `CHANGE_USER_ACTIVE_ITEM`, assist-item and room-forward packets | Needs full trace |
| 73 | Matchmaking / quick join / room-kind rules | quick join, matching room, room-kind entry/penalty/playcount | Needs full trace |
| 74 | Race / relay / team / survival core modes | race length, relay, team, survival, round and goal-in families | Needs full trace |
| 75 | Runlympic / Retro Race / Running Man | `Runlympic_*`, `RETRO_RACE`, `RUNNING_MAN2` | Needs full trace |
| 76 | Assault / Rumble / Assault Raid | `ASSAULT_MODE`, `ASSAULT_RAID`, multiple Rumble mode processors | Needs full trace |
| 77 | Anubis / Journey to the West / dungeon raids | `ANUBIS_*`, `JOURNEY_TO_THE_WEST`, `DUNGEON_RAID` | Needs full trace |
| 78 | Chaos / Last Chaos / territory modes | `CHAOS_*`, `COMPETITION_EVENT_LAST_CHAOS_*` | Needs full trace |
| 79 | Nightmare Lab / Tower of Ordeal | `NIGHTMARE_LAB_*`, `TOWER_OF_ORDEAL` | Needs full trace |
| 80 | Guild Arena / GuildMatch occupation room | Guild Arena processor and GuildMatch room-inner packets | Needs full trace |
| 81 | Court / verdict / discussion modes | `COURT_*` Room families and related UI | Needs full trace |
| 82 | Park / NPC / social mini-games | Park UI, NPC, park room and park mini-game classes | Needs full trace |
| 83 | Farm / Guild Farm / farm map objects | `FARM_*`, `GUILDFARM_*`, farm map/item/action-object managers | Needs full trace |
| 84 | Fishing / Airship Fishing | `FISHING_*`, `AIR_SHIP_FISHING_*`, Fishing System manager | Needs full trace |
| 85 | Animal Racing / pets / pet training | `AnimalRacing_*`, animal avatar, pet training and pet object classes | Needs full trace |
| 86 | MapCraft / user maps / bookmarks / blacklist / file transfer | `MAP_CRAFT`, map bookmark, map blacklist, file transfer and farm map save | Needs full trace |

## H. Client-side content and support systems

| # | Client system | Client evidence / protocol family | Audit status |
|---:|---|---|---|
| 87 | GUI/resource and content loading | `gui/`, `gui2/`, `gui3/`, script/data resource paths | Inventory-confirmed; content dependency catalogue pending |
| 88 | In-game object, trigger, boss, and mode processors | `MODE_PROC::`, game object managers, object sync callbacks | Needs mode-by-mode trace |
| 89 | Video / sound / rendering / input support | client engine and resource classes; not all are Server-backed systems | Separate client-engine inventory |
| 90 | User-generated map content and transfer | MapCraft and map-file transfer callbacks | Needs full trace |
| 91 | Client web page / external integrations | client web page URL, platform token, billing/community integrations | Needs full trace |

## Findings that must remain separated

1. **Talesbook is a Client feature family, not synonymous with generic item on/off.** The Client contains TalesBook/TalesBookEdit/SetTalesBook resources and separate Fairy Tale Book packet families. Items 58018/58019 are known to be usable item records but are not MyRoom test items; their Talesbook-side support remains a distinct version-compatibility task.
2. **MyRoom is not the same as room/game-room.** MyRoom uses the Agent MyRoom protocol and its own Real/Costume/stat state. Room inner packets are a different namespace.
3. **Agent outer, Room inner, Community, Relay, and UDP are different transports/namespaces.** Equal numeric values across them are not evidence of equivalence.
4. **Opcode name presence is not proof of a working feature.** Each system needs Client request serialization, Server RX route, handler/state/DB behavior, Server TX serializer, Client receive dispatch, and failure-path verification.
5. **R187237 and R188607 are separate protocol profiles.** R187237 numbers and layouts must never be copied into the R188607 profile without direct evidence.

## Current analysis coverage

- Verified exact R188607 executable identity and SHA-256.
- Enumerated 2,457 opcode CSV entries and separated Agent / Room / other namespaces.
- Inspected Client symbol/class strings and GUI/resource roots; confirmed a broad set of additional systems not represented by the current Server implementation list.
- Existing detailed static protocol work covers selected MyRoom, StatSystem, and GuildMatch paths only.
- **Not yet complete:** full request/receive-dispatcher/body audit for all 91 catalogue entries; server support matrix; DB contract matrix; runtime validation matrix. This is the next analysis work, before any system implementation is started.


## Foundation Win → Quick Win planning direction — 2026-12-13

The owner selected dependency-first prioritization: complete foundations that unlock the most Client-visible Quick Wins before implementing those Quick Wins. The active foundation order is recorded in `R188607_Client_Audit_Roadmap.md`:

1. Lobby Core + Lobby Event
2. Account / Player Data
3. Inventory + Item Lifecycle
4. Currency + Economy Transactions
5. Event / Reward Framework
6. Character / Avatar / Stat Foundation
7. Social / Community Foundation
8. Room / Gameplay Foundation

Auction is treated as a downstream Quick Win, not an isolated first task: the R188607 Lobby Event UI entry and Client-to-Server route must be audited and made usable before Auction operations are considered reachable. The owner authorized Lobby Core + Lobby Event work on 2026-12-13. The initial findings are in [R188607 Lobby Event Foundation Audit](../R188607/R188607_Lobby_Event_Foundation_Audit.md); the report distinguishes confirmed source gaps from packet-layout unknowns and does not claim runtime readiness.
