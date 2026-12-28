// Static evidence-boundary acceptance for the R188607 Lobby Event Channel selector.
// This protects the distinction between a native dialog/factory capability and a
// proven visible click-to-TypeID47 row handoff. It does not test live Client behavior.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const status = read('reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md');
const descriptorCrosscheck = read('reports/R188607/R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md');
const parserTrace = read('reports/R188607/R188607_EventChannelListInfo_Native_Parser_Trace.md');
const raw2184DeepDive = read('reports/R188607/R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md');
const native = read('reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md');
const selector = read('reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md');
const matrix = read('reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md');
const gate = read('reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md');
const nextTasks = read('.ai/NEXT_TASKS.md');
const frontier = read('reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md');
const tradingPost = read('reports/R188607/R188607_Atelier_TradingPost_Configurable_Parameters.md');
const continuity = read('.ai/AI_CONTINUITY.md');
const worklog = read('.ai/AI_WORKLOG.md');

const loginManager = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const serverSettingManager = read('AgentServer/AgentServer/ServerSettingManager.cs');
const form1 = read('AgentServer/AgentServer/Form1.cs');

ok(status.includes('native `CTRLobbyUI::onButtonClick` exact-name branch activates/shows the dedicated `LobbyChannelDlgEvent.gui` child'),
   'status report must state the statically proven native child-dialog activation edge');
ok(status.includes('visible ImageButton → native callback registration') &&
   status.includes('selected-row callback') && status.includes('unproven'),
   'status report must keep visible-control registration and selector-row handoff unresolved');
ok(status.includes('## 2026-12-26 — Selector descriptor correction') &&
   status.includes('two active `2025Atelier` records') &&
   status.includes('does **not** close the visible ImageButton'),
   'Control Separation must supersede older missing-resource notes without overclaiming the click path');
ok(descriptorCrosscheck.includes('Research branch/revision: `main` / `b3d8e191e06aadc5932c1b74cd3066180571bceb`') &&
   descriptorCrosscheck.includes('`c6f99c6b7d252cec8d447a76006545c7e796928c`') &&
   descriptorCrosscheck.includes('19,194') &&
   descriptorCrosscheck.includes('33,638'),
   'descriptor cross-check must bind GUI evidence to exact Research revision, Blob and byte offsets');
ok(native.includes('## 26. 2026-12-26 — CompetitionEvent PointGathering callback roots') &&
   native.includes('onRecvCompetitionEventPointGatheringRankAck') &&
   native.includes('`0x1416221B3`') &&
   native.includes('`0x142B40AD0`'),
   'Native Trace must bind the RankAck diagnostic to its global +0x168 callback callsite');
ok(native.includes('different receiver:') &&
   native.includes('`0x14123C030`') &&
   native.includes('`0x14162206E`'),
   'Native Trace must distinguish the TeamPointAck receiver root from RankAck');
ok(native.includes('raw426 → logical1632') &&
   native.includes('raw1132 → logical1826') &&
   native.includes('`0x1416369F0`') &&
   native.includes('`0x141636B26`'),
   'Native Trace must preserve legacy TeamPoint mapping and the still-unnamed +0xD8 tree update');
ok(raw2184DeepDive.includes('## 14. Keep named CompetitionEvent RankAck') &&
   raw2184DeepDive.includes('RankAck/+0x168') &&
   raw2184DeepDive.includes('raw2184 nested-selector dispatcher') &&
   raw2184DeepDive.includes('raw426/logical1632'),
   'raw2184 deep dive must explicitly keep legacy CompetitionEvent callbacks separate');
ok(raw2184DeepDive.includes('exact outer raw opcode number') &&
   raw2184DeepDive.includes('unassigned') &&
   raw2184DeepDive.includes('No raw2184 response ACK'),
   'raw2184 deep dive must not invent a RankAck or nested-command response mapping');
ok(frontier.includes('## 39. 2026-12-26') &&
   frontier.includes('RankAck-named') &&
   frontier.includes('legacy `TeamPointAck`') &&
   frontier.includes('raw426/logical1632'),
   'active Frontier must supersede the old +0x168 unknown boundary without merging raw2184');
ok(nextTasks.includes('Refined native result') &&
   nextTasks.includes('producer/caller of the +0xD8') &&
   nextTasks.includes('outside raw2184'),
   'NEXT_TASKS must resume at the remaining +0xD8 producer and preserve domain separation');
ok(continuity.includes('Native PointGathering callback boundary correction') &&
   continuity.includes('Do not map either the RankAck-labelled routine or legacy TeamPoint raw426 to raw2184'),
   'AI Continuity must preserve the new callback-root distinction');
ok(parserTrace.includes('(.+?),(.+?),(.+?)') &&
   parserTrace.includes('`0x141058AB0`') &&
   parserTrace.includes('`0x141057C20`') &&
   parserTrace.includes('`0x141ECE950`'),
   'parser trace must bind the catalogue file to its native Lobby-init loader/parser path');
ok(parserTrace.includes('Capture group 1') &&
   parserTrace.includes('`+0x48`') &&
   parserTrace.includes('`0x14008ECB0`') &&
   parserTrace.includes('`0x14002AFF0`') &&
   parserTrace.includes('Capture group 1') &&
   parserTrace.includes('`2025Atelier`'),
   'parser trace maps absolute slot3 to capture group1/control name');
 ok(parserTrace.includes('Capture group 2') &&
   parserTrace.includes('`+0x60`') &&
   parserTrace.includes('`0x141058248`') &&
   parserTrace.includes('Capture group 2') &&
   parserTrace.includes('order') &&
   parserTrace.includes('`45`'),
   'parser trace maps absolute slot4 to capture group2/order key');
 ok(parserTrace.includes('Capture group 3') &&
   parserTrace.includes('`+0x78`') &&
   parserTrace.includes('`0x14105858C`') &&
   parserTrace.includes('Capture group 3') &&
   parserTrace.includes('`EVENT_CHANNEL_TYPE=47`') &&
   parserTrace.includes('second-tree node'),
   'parser trace maps absolute slot5 to capture group3/Event Channel tree key');
 ok(parserTrace.includes('adds 2') &&
   parserTrace.includes('logical result 0') &&
   parserTrace.includes('full-match check') &&
   parserTrace.includes('absolute vector slot 2'),
   'parser trace proves the logical-to-absolute match-result offset');
ok(native.includes('## 25. 2026-12-26 — EventChannelListInfo regex capture and tree-key mapping') &&
   native.includes('Absolute slot2 is logical result0/full match') &&
   native.includes('capture groups1/2/3') &&
   native.includes('EVENT_CHANNEL_TYPE'),
   'Native NameDispatch preserves the proven capture-group/tree-key mapping');
ok(selector.includes('### 11.4 Confirmed native regex-capture and tree-key mapping') &&
   selector.includes('group2 / slot4') &&
   selector.includes('group3 / slot5') &&
   selector.includes('second native tree'),
   'selector parameter ledger records the confirmed order/type tree keys');
 ok(descriptorCrosscheck.includes('## 8. Confirmed native regex-capture and tree-key mapping') &&
   descriptorCrosscheck.includes('numeric key in the second tree') &&
   descriptorCrosscheck.includes('duplicate GUI descriptor is active'),
   'descriptor cross-check records type-key source and open GUI edge');
ok(descriptorCrosscheck.includes('`2025Atelier,45,47`') &&
   descriptorCrosscheck.includes('active') &&
   descriptorCrosscheck.includes('Selector row click → TypeID47'),
   'descriptor cross-check must preserve active button/catalogue TypeID47 evidence and unresolved callback');
ok(native.includes('Branch activates `LobbyChannelDlgEvent.gui` child through mode 2'),
   'native trace must preserve the mode-2 selector child activation evidence');
ok(native.includes('Visible ImageButton → resolved pointer → callback registration') &&
   native.includes('Dialog row population / selected-row callback') &&
   native.includes('Not proven'),
   'native trace must retain unresolved UI registration and row-selection edges');
ok(native.includes('## 24. 2026-12-26 — Research selector descriptor') &&
   native.includes('two active `2025Atelier` records') &&
   native.includes('selected-row callback → TypeID47'),
   'native trace must record the found descriptor but preserve the open callback edge');
ok(selector.includes('## 11. 2026-12-26 — Selector GUI descriptor cross-check') &&
   selector.includes('`2025Atelier,45,47`') &&
   selector.includes('Which duplicate record is instantiated/hit-tested'),
   'selector parameter report must record exact new values and runtime uncertainty');
ok(matrix.includes('The selector descriptor now exists') &&
   matrix.includes('`2025Atelier,45,47`') &&
   matrix.includes('selected-row callback to the TypeID47 factory'),
   'Feature Matrix must distinguish the new descriptor from unresolved row callback');
ok(nextTasks.includes('G01 latest selector-resource frontier') &&
   nextTasks.includes('two active `2025Atelier` ImageButton descriptors') &&
   nextTasks.includes('Still open: visible'),
   'active NEXT_TASKS must resume from latest descriptor evidence and remaining runtime edge');
ok(continuity.includes('Current G01 selector descriptor evidence correction') &&
   continuity.includes('Frontier §37') &&
   continuity.includes('visible callback registration'),
   'continuity must carry latest Research revision and unresolved runtime path');

ok(gate.includes('Server revision inspected: ec4d47c6932048c70d0cd3b5e130dfae62123825') &&
   gate.includes('807b1cb65238e99c5518e4150ed73f77210539fb') &&
   gate.includes('b86830822ffa69fa0b026a6ad04ca3d5b6b12d67'),
   'parameter report must identify current Server source revision and blobs');

ok(frontier.includes('Parent +0x68/+0x78 bubbling is keyboard input') &&
   frontier.includes('CTRCommonUIBase::onKeyUp') &&
   frontier.includes('EventChannelBtn visible click → primary Lobby slot `+0x28` | Still unproven'),
   'frontier must distinguish keyboard bubbling from the unresolved Lobby click callback');
ok(frontier.includes('0x14036E600') && frontier.includes('CTRSelectShopMainPopupDialog') &&
   frontier.includes('CTRCapsuleMachineV2ItemInfoDlg'),
   'frontier must retain RTTI exclusions for non-Lobby owner/command candidates');
ok(nextTasks.includes('WM_LBUTTONUP 0x202→event3') &&
   nextTasks.includes('CGUIControl+0x78') &&
   nextTasks.includes('not EventChannelBtn'),
   'active G01 queue must preserve the mouse-event map and three separate downstream routes');
ok(frontier.includes('WM_LBUTTONUP (0x202) → 3') &&
   frontier.includes('0x1416D4BD8') && frontier.includes('0x1416DA030') &&
   frontier.includes('0x1416D9780') && frontier.includes('0x1419D20B0'),
   'frontier must preserve the exact click, callback-list and command dispatch callsites');
ok(frontier.includes('| EventChannelBtn registered in that callback vector | Not found / not proven |') &&
   frontier.includes('| EventChannelBtn visible click → primary `CTRLobbyUI::onButtonClick` slot `+0x28` | Still unproven |'),
   'frontier must keep the specific EventChannelBtn registration edge unresolved');
ok(status.includes('`GoToPark_169`') && status.includes('must not be used as the Type 47 Event Channel bootstrap'),
   'Park control must remain explicitly separated from EventChannelBtn');
ok(frontier.includes('first DWORD in the EventChannelBtn ImageButton descriptor is 0') &&
   frontier.includes('0x1413E206E') && frontier.includes('0x140132B40') &&
   frontier.includes('ID is allocated at runtime'),
   'frontier must prove EventChannelBtn ControlID zero is allocated by the runtime GUI manager');
ok(frontier.includes('setCommandID') && frontier.includes('0x1418B85D3') &&
   frontier.includes('0x1418B66F0') && frontier.includes('0x1418B688D') &&
   frontier.includes('CCommandTarget slot +0x08'),
   'frontier must distinguish the script command setter and CCommandTarget route from Lobby onButtonClick');
ok(frontier.includes('EventChannelBtn calls setCommandID / receives a command ID | Not found in checked Research sources') &&
   frontier.includes('EventChannelBtn click → primary CTRLobbyUI::onButtonClick +0x28 | Still unproven'),
   'frontier must retain the bounded missing-script and visible-click proof boundary');
ok(nextTasks.includes('runtime ID from the GUI-manager generation/free-slot path') &&
   nextTasks.includes('setCommandID(controlId,name)') &&
   nextTasks.includes('obtain the loaded EventChannelBtn instance\'s generated ControlID'),
   'active G01 queue must resume from runtime identity instead of static ControlID guessing');
ok(tradingPost.includes('script/eventchannel/winter2025/atelier_tradingpostdata.data') &&
   tradingPost.includes('97ddbc43cd8d4e17364da50ae22e2b26a53d8f38') &&
   tradingPost.includes('9be91d63932e102f3f6e887f44d81dd665279d94'),
   'Trading Post parameter report must identify the exact Client resource, blob and Research revision');
ok(tradingPost.includes('"Type": 101') && tradingPost.includes('"ConsumeItem": 132291') &&
   tradingPost.includes('"ConsumeCondition": 100') &&
   tradingPost.includes('"Type": 102') && tradingPost.includes('"ConsumeItem": 0') &&
   tradingPost.includes('"ConsumeCondition": 1700') &&
   tradingPost.includes('"Type": 103') && tradingPost.includes('"ConsumeItem": 132307'),
   'Trading Post report must preserve the three exact TabInfo rows and raw field values');
ok(tradingPost.includes('0x140CBF310') &&
   tradingPost.includes('Client-side inventory-owned-item count') &&
   tradingPost.includes('key 2') && tradingPost.includes('+0x96F0') &&
   tradingPost.includes('Type values') && tradingPost.includes('101/102/103'),
   'Trading Post report must separate inventory and Client-manager count sources from unknown Type meanings');
ok(tradingPost.includes('No start/end date, schedule, timezone') &&
   tradingPost.includes('ConsumeItem=0') &&
   tradingPost.includes('not an unlimited/sentinel value') &&
   tradingPost.includes('Count1') && tradingPost.includes('Count2') && tradingPost.includes('Count3'),
   'Trading Post report must retain missing schedule/timezone, zero-value caution and count-control naming evidence');
ok(tradingPost.includes('0x1401708B0') &&
   tradingPost.includes('0x140170690') &&
   tradingPost.includes('does not block this local control setup waiting for the corresponding network responses') &&
   tradingPost.includes('not by itself proof that Type47 root creation or page opening fails'),
   'Trading Post report must preserve local initializer order and the asynchronous ACK/resource-mismatch boundary');
ok(frontier.includes('## 23. Type47 local initializer versus asynchronous bootstrap responses') &&
   frontier.includes('Trading Post configurable-parameter report') &&
   frontier.includes('Count1') && frontier.includes('raw2170 TR Auction nested command4'),
   'frontier must cross-link the new TabInfo source and the Type47 local/UI initialization sequence');
ok(status.includes('Type47 local Trading Post/Mission initializer and asynchronous ACK boundary') &&
   status.includes('R188607_Atelier_TradingPost_Configurable_Parameters.md'),
   'Control Separation report must link local UI counts to the separate parameter report');
ok(matrix.includes('Type47 local initializer / Trading Post TabInfo boundary') &&
   matrix.includes('ConsumeCondition 1700') &&
   matrix.includes('not proven to block root page activation'),
   'Feature Matrix must retain the local display/read and missing-Auction-ACK boundary');
ok(frontier.includes('## 24. The +0xDD0 button-owner route is the PC Room handler') &&
   frontier.includes('0x141240210') &&
   frontier.includes('PcRoomOnBtn') && frontier.includes('PcRoomOffBtn') &&
   frontier.includes('does not call primary CTRLobbyUI::onButtonClick'),
   'frontier must classify the +0xDD0 special owner as PC Room-only, not EventChannelBtn');
ok(frontier.includes('Correct root-construction identity') &&
   frontier.includes('0x14123B720') &&
   frontier.includes('0x14123BC10') &&
   frontier.includes('destructor, not its constructor'),
   'frontier must preserve the corrected CTRLobbyUI construction/destruction addresses');
ok(frontier.includes('## 25. Complete Research-tree check') &&
   frontier.includes('5,560') &&
   frontier.includes('gui/lobby/LobbyChannelDlgEvent.gui') &&
   frontier.includes('lobbychanneldlg_init.data') &&
   frontier.includes('"NpcMatchMode":"0"') &&
   frontier.includes('2025Atelier,45,47'),
   'frontier must retain the complete selector resource-tree boundary and exact catalogue/config evidence');
ok(frontier.includes('eventchannelrenewallobby.data') &&
   frontier.includes('2023_DimensionTryOut') &&
   frontier.includes('not the Atelier UI configuration'),
   'frontier must keep legacy EventChannelRenewal resources separate from Winter2025 Atelier');
ok(status.includes('PC Room owner route') &&
   status.includes('visible ImageButton → primary root callback') &&
   status.includes('remain unproven'),
   'status report must keep the click path unresolved and classify the PC Room owner route');
ok(nextTasks.includes('2026-12-24 PC Room owner-route exclusion + complete selector resource-tree check') &&
   nextTasks.includes('obtain the installed R188607 selector GUI') &&
   nextTasks.includes('Frontier §§24–25'),
   'active queue must resume from installed selector GUI/runtime evidence rather than repeat static scans');
ok(!continuity.includes('continues through selector creation (0x1410620D0) and selection (0x141059540)'),
   'continuity must not overstate visible EventChannelBtn click-to-selector proof');
ok(continuity.includes('Native handler/loader route is statically confirmed; visible click and row handoff are not') &&
   continuity.includes('Frontier §§24–25'),
   'continuity must carry the corrected proof boundary forward');

ok(frontier.includes('## 26. Selector GUI resource-resolution failure suppresses the descriptor/Type47 path') &&
   frontier.includes('0x141061C67') && frontier.includes('0x1413E1CA0') &&
   frontier.includes('0x141061C6C') && frontier.includes('0x141CE4118') &&
   frontier.includes('ERR_INIT_USER_INTERFACE'),
   'frontier must preserve the child-root resolver null path and exact initialization-error key');
ok(frontier.includes('0x141061DE4') && frontier.includes('0x14136D6B0') &&
   frontier.includes('gui\\\\message.gui') && frontier.includes('CGUIAnimatorScaleUpFadeIn'),
   'frontier must distinguish the generic animated message UI path from a guaranteed visible modal');
ok(frontier.includes('0x141062115') && frontier.includes('0x141062119') &&
   frontier.includes('0x141062987') && frontier.includes('0x1410622D1') &&
   frontier.includes('0x141059330'),
   'frontier must assert the descriptor loader returns before TypeID factory when child root is null');
ok(frontier.includes('0x141243039') && frontier.includes('0x14124303E') &&
   frontier.includes('without checking root/load success'),
   'frontier must keep the parent handler continuation separate from child load success');
ok(frontier.includes('not proof that the installed Client currently lacks the resource') &&
   frontier.includes('Null can represent failure to resolve/load/register/construct the GUI root') &&
   frontier.includes('resolver result is null'),
   'frontier must preserve the conditional nature of the failure cause');
ok(nextTasks.includes('2026-12-24 conditional selector-root failure chain') &&
   nextTasks.includes('do not patch Server ACKs for this pre-ACK failure'),
   'active task queue must prioritize the pre-ACK resource/runtime discriminator');
ok(continuity.includes('ERR_INIT_USER_INTERFACE') &&
   continuity.includes('descriptor loader `0x1410620D0` returns before factory iteration'),
   'continuity must carry the new conditional resource-load failure frontier');


ok(frontier.includes('## 27. Repository-history and mounted-file audit confirms the installed selector asset is still unavailable') &&
   frontier.includes('Research repo') && frontier.includes('0 commits') &&
   frontier.includes('TRTH_SERVER_2021') && frontier.includes('3,119') &&
   frontier.includes('REPLACE_WITH_REAL_MD5'),
   'frontier must preserve the exact selector-resource provenance and mounted launcher-package audit');
ok(frontier.includes('no installed Client resource package or selector GUI is present') &&
   frontier.includes('None of these checks proves the asset is missing from the user'),
   'frontier must distinguish workspace/repository absence from installed Client state');
ok(nextTasks.includes('2026-12-24 selector asset source/provenance closure') &&
   nextTasks.includes('obtain the installed R188607 resource package or live resolver capture'),
   'active queue must keep the installed-resource/runtime capture as the next concrete discriminator');
ok(continuity.includes('unavailable in the checked commit histories/current mounted workspace') &&
   continuity.includes('Frontier §27'),
   'continuity must carry repository history and mounted input boundary');


ok(frontier.includes('## 28. Lobby Channel root is preloaded during Lobby UI initialization; mode 2 only shows it') &&
   frontier.includes('ChannelModeDlgBase') &&
   frontier.includes('0x14123CA1F') && frontier.includes('0x14123CA60') &&
   frontier.includes('0x14122E8C2') && frontier.includes('0x141061C67') &&
   frontier.includes('0x141061C6C'),
   'frontier must prove that the selector child root is preloaded during Lobby construction through ChannelModeDlgBase');
ok(frontier.includes('ChannelBonusBase') &&
   frontier.includes('not the ChannelModeDlgBase gate') &&
   frontier.includes('optional child/layout context'),
   'frontier must keep ChannelBonusBase separate from the pre-load anchor');
ok(frontier.includes('Unknown file type.') &&
   frontier.includes('File version is Newer than loader.') &&
   frontier.includes('CTRUserInterface::loadGUI failed! %s') &&
   frontier.includes('not a dialog.') &&
   frontier.includes('Do not report "file not found"'),
   'frontier must preserve the resolver failure taxonomy and avoid unsupported file-not-found attribution');
ok(native.includes('## 14. 2026-12-24') &&
   native.includes('Mode 2 does not call 0x141061BC0') &&
   native.includes('preloaded during Lobby initialization'),
   'native trace must state that the click shows the cached root rather than loading it');
ok(status.includes('Lobby Channel child-root preload chronology correction') &&
   status.includes('observe Lobby initialization rather than waiting until a click') &&
   status.includes('ChannelModeDlgBase') &&
   status.includes('ChannelBonusBase'),
   'control-separation summary must carry the corrected breakpoint timing and distinct frame anchors');
ok(nextTasks.includes('2026-12-24 timing correction') &&
   nextTasks.includes('Capture the resolver and child') &&
   nextTasks.includes('during Lobby entry') &&
   nextTasks.includes('Resolver null is not synonymous with missing file'),
   'active NEXT_TASKS must resume at Lobby initialization and avoid calling all null results missing files');
ok(continuity.includes('Critical timing correction: selector GUI is preloaded at Lobby initialization') &&
   continuity.includes('0x14123CA1F') && continuity.includes('0x14122E8C2') &&
   continuity.includes('0x1413E1CA0'),
   'continuity must preserve the corrected pre-click preload breakpoint sequence');


ok(selector.includes('## 9. TypeID47 pre-factory predicate') &&
   selector.includes('CNetClientManager') &&
   selector.includes('0x142A9C6E0') &&
   selector.includes('.?AVCNetClientManager@@') &&
   selector.includes('member +0x93C8') &&
   selector.includes('atoi(value_string) == 34 decimal (0x22)'),
   'selector parameter report must identify the CNetClientManager singleton owner and exact atoi predicate');
ok(selector.includes('GS:0x58') &&
   selector.includes('MSVC thread-safe function-local-static initialization bookkeeping') &&
   selector.includes('not a TLS object') &&
   selector.includes('not thread-local'),
   'parameter report must distinguish static initialization TLS bookkeeping from settings storage');
ok(selector.includes('ATTENDANCE_TEST_MODE') &&
   selector.includes('0x140160F43') &&
   selector.includes('0x1400C35A0') &&
   selector.includes('code/resource/packet that populates the CNetClientManager map'),
   'parameter report must preserve independent map-reader evidence and unresolved population source');
ok(frontier.includes('## 29. TypeID47 pre-factory useCompetitionEvent predicate') &&
   frontier.includes('CNetClientManager') &&
   frontier.includes('0x142A9C6E0') &&
   frontier.includes('CNetClientManager+0x93C8') &&
   frontier.includes('atoi(value_string) == 34'),
   'frontier must preserve the corrected singleton owner and pre-factory condition');
ok(frontier.includes('GS:0x58') &&
   frontier.includes('MSVC thread-safe function-local-static initialization guard') &&
   frontier.includes('ATTENDANCE_TEST_MODE') &&
   !frontier.includes('per-thread settings map'),
   'frontier must not describe the manager settings tree as thread-local');
ok(native.includes('## 15. 2026-12-24 — Descriptor preflight and TypeID47 useCompetitionEvent gate') &&
   native.includes('## 16. 2026-12-24 — CNetClientManager tree ownership and shared setting consumers'),
   'native trace must record both the TypeID47 gate and separate shared-setting consumer section');
ok(native.includes('Static storage is initialized once at 0x142A9C6E0') &&
   native.includes('MSVC thread-safe function-local-static guard bookkeeping') &&
   native.includes('they do not create separate manager instances'),
   'native trace must distinguish static manager storage from thread-local initialization bookkeeping');
ok(status.includes('Corrected ownership: CNetClientManager singleton, not TLS object') &&
   status.includes('GS:0x58') &&
   status.includes('shared settings tree'),
   'status report must supersede the previous incorrect per-thread ownership statement');
ok(nextTasks.includes('TypeID47 gate corrected') &&
   nextTasks.includes('CNetClientManager') &&
   nextTasks.includes('atoi(value_string)==34') &&
   nextTasks.includes('that populates this manager map'),
   'active queue must resume from the singleton settings-map provider path');
ok(continuity.includes('corrected singleton ownership') &&
   continuity.includes('process-wide function-local static singleton') &&
   continuity.includes('same manager map') &&
   !continuity.includes('per-thread object returned by 0x14003B050'),
   'continuity must carry the corrected process-wide singleton ownership');
ok(worklog.includes('Superseding correction: useCompetitionEvent map is CNetClientManager static storage') &&
   worklog.includes('do not allocate a per-thread object') &&
   worklog.includes('0x142A9C6E0'),
   'worklog must explicitly supersede the previous TLS-object interpretation');
ok(selector.includes('This is not a TLS object and not a per-thread settings map') &&
   selector.includes('it is not thread-local') &&
   frontier.includes('The setting tree belongs to CNetClientManager, not TLS') &&
   native.includes('not a per-thread object') &&
   native.includes('They do not make the CNetClientManager object or its +0x93C8 settings tree thread-local'),
   'active G01 reports must explicitly classify the settings tree as process-wide static storage and TLS as initialization bookkeeping');


ok(selector.includes('## 10. Client ServerSetting ACKs populate the exact map used by the TypeID47 preflight') &&
   selector.includes('eServer_GET_SERVERSETTING_INFO_ACK') &&
   selector.includes('eServer_GET_SERVERSETTING_INFO_CHANGED_ACK') &&
   selector.includes('CNetClientManager+0x93C0') &&
   selector.includes('CNetClientManager+0x93D0') &&
   selector.includes('fdOnlyServerSetting=true') &&
   selector.includes('does not seed useCompetitionEvent') &&
   selector.includes('competitionEventOn is a separate server-side key and is not equivalent to useCompetitionEvent'),
   'selector parameter report must connect the initial ServerSetting wire producer to the Client TypeID47 map without guessing DB contents');
ok(selector.includes('WriteAnsiFixed_intSize') &&
   selector.includes('The method name is misleading') &&
   selector.includes('short') &&
   selector.includes('no packet-builder change is justified'),
   'parameter report must document the resolved raw1201 string-writer naming trap');
ok(frontier.includes('## 30. ServerSetting raw193 is the producer of the Client map consumed by TypeID47') &&
   frontier.includes('0x1406CBC90') &&
   frontier.includes('0x140180610') &&
   frontier.includes('0x1410592DA') &&
   frontier.includes('Actual DB row and packet contents are unavailable'),
   'frontier must record the ServerSetting raw193 producer to TypeID47 consumer chain and DB boundary');
ok(native.includes('## 17. 2026-12-24') &&
   native.includes('raw193') && native.includes('raw1201') &&
   native.includes('WriteAnsiFixed_intSize') &&
   native.includes('no serializer mismatch was found'),
   'native trace must preserve both Client receive handlers and the writer-width cross-check');
ok(status.includes('ServerSetting ACK feeds the exact TypeID47 Client settings map') &&
   status.includes('all tblserversettinginfo rows with fdOnlyServerSetting=false') &&
   status.includes('Missing or server-only useCompetitionEvent') &&
   status.includes('The deployed row/value remains unverified'),
   'Control Separation must state the client-visible row filter and unresolved deployed DB value');
ok(nextTasks.includes('ServerSetting producer→consumer link') &&
   nextTasks.includes('Client +0x93D0') &&
   nextTasks.includes('actual DB row'),
   'active task queue must resume from DB-to-wire-to-Client map correlation');
ok(continuity.includes('Raw193 ServerSetting ACK is the producer of TypeID47') &&
   continuity.includes('CNetClientManager+0x93C0') &&
   continuity.includes('fdOnlyServerSetting is false') &&
   continuity.includes('actual deployed row/value has not been queried'),
   'continuity must preserve the new producer-to-consumer link and data boundary');
ok(worklog.includes('G01 ServerSetting raw193 producer→TypeID47 preflight consumer closure') &&
   worklog.includes('WriteAnsiFixed_intSize') &&
   worklog.includes('No Server source, serializer'),
   'worklog must preserve the trace and no-production-change boundary');


const settingLogAt = loginManager.indexOf('TraceR188607Type47ServerSetting');
const settingPacketSendAt = loginManager.indexOf('Client.SendAsync(new NP_Byte(DBInit.GameServerSetting))');
const settingGuardAt = loginManager.lastIndexOf('if (traceR188607Type47)', settingLogAt);
ok(settingLogAt >= 0 &&
   settingGuardAt >= 0 &&
   settingLogAt < settingPacketSendAt &&
   loginManager.includes('state={3} source={4} value={5} fdOnlyServerSetting={6}') &&
   loginManager.includes('R188607RuntimeDefault') && loginManager.includes('DatabaseRow') &&
   loginManager.includes('clientWireSettingCount={7} logicalOpcode=1200 expectedRaw=193 packetBytes={8}') &&
   loginManager.includes('"Missing"') &&
   loginManager.includes('"ServerOnly"') &&
   loginManager.includes('"ClientVisible"'),
   'LoginProcess must log the loaded useCompetitionEvent snapshot only for R188607 immediately before raw193 send');
const startupLoadAt = form1.indexOf('ServerSettingHolder.LoadServerSettingInfo()');
const loginInitAt = form1.indexOf('LoginTrafficManager.Init()');
ok(startupLoadAt >= 0 && loginInitAt > startupLoadAt,
   'Form1 must load and build the settings snapshot before LoginTrafficManager starts');
ok(serverSettingManager.includes('UPDATE tblserversettinginfo SET fdValue') &&
   !serverSettingManager.includes('ServerSettingHolder.LoadServerSettingInfo()') &&
   !serverSettingManager.includes('new ServerSettingChange'),
   'ServerSettingManager edit path must remain documented as DB/grid-only and not be mistaken for runtime refresh');
ok(frontier.includes('## 31. ServerSetting payload is cached at AgentServer startup') &&
   frontier.includes('TraceR188607Type47ServerSetting') &&
   frontier.includes('Restart AgentServer after modifying/creating') &&
   selector.includes('## 10.7 Startup snapshot and admin-edit refresh boundary') &&
   selector.includes('## 10.8 R188607-only per-login diagnostic'),
   'reports must preserve the startup snapshot, admin-edit boundary and per-login diagnostic');

ok(frontier.includes('## 32. Historical Lobby-resource scan — SubLobbyFrame is not in lobby.gui (not the resolver root)') &&
   frontier.includes('ASCII or UTF-16LE') &&
   frontier.includes('does **not** prove the resolver returns null') &&
   frontier.includes('Main_Frame.gui') &&
   frontier.includes('Section §33 supersedes that open question'),
   'frontier must preserve the Lobby resource scan while applying the resolved Main_Frame root correction');
ok(native.includes('## 19. 2026-12-25 — Lobby resource string inventory vs SubLobbyFrame tree lookup') &&
   native.includes('97,865 bytes') &&
   native.includes('two `ImageButton` records at byte offsets 2363 and 51103') &&
   native.includes('no `SubLobbyFrame` / `SubLobby` literal'),
   'native trace must carry the exact resource blob inventory and distinguish absent path text from runtime lookup outcome');
ok(status.includes('2026-12-25 — EventChannelBtn path-prefix / root-identity boundary') &&
   status.includes('It does **not** establish a null result or missing installed asset') &&
   status.includes('actual tree object passed in RCX at `0x14123CCB1`'),
   'Control Separation must state the root-identity follow-up without asserting a resolver failure');
ok(frontier.includes('| `GoToPark_169` | 49733, 97217 | Two `ImageButton` records |') &&
   frontier.includes('| `EventChannelBtn` | 2363, 51103 | Two `ImageButton` records |') &&
   frontier.includes('not the EventChannelBtn records'),
   'resource evidence must keep the exact Park and Event Channel ImageButton records/offsets distinct');
ok(frontier.includes('GUI child-tree lookup') &&
   frontier.includes('separate resource-provider/type/version/dialog validation path') &&
   frontier.includes('0x1413E1CA0'),
   'acceptance must keep the SubLobbyFrame path resolver distinct from the LobbyChannelDlgEvent resource resolver');
ok(frontier.includes('## 33. CTRLobbyUI root identity resolved') &&
   frontier.includes('Main_Frame.gui') &&
   frontier.includes('[RSI+0x18]') &&
   frontier.includes('[RSI+0xF90]') &&
   frontier.includes('Root identity is closed statically'),
   'frontier must prove the separate Main_Frame/Lobby roots and close the earlier RCX identity question');
ok(native.includes('## 20. 2026-12-26 — Main_Frame vs Lobby GUI root split') &&
   native.includes('0x14123CC8F') &&
   native.includes('0x14123CCCF') &&
   native.includes('0x14123C244') &&
   native.includes('0x14123C4F8') &&
   frontier.includes('0x14123CBC7'),
   'reports must preserve Main_Frame path lookup and Lobby root preload callsites, including GuildChannelBtn');
ok(status.includes('2026-12-26 — Root provenance correction') &&
   status.includes('Main_Frame root') &&
   status.includes('ChannelModeDlgBase'),
   'Control Separation must replace the open root-identity frontier with the proven Main_Frame/Lobby root split');
ok(nextTasks.includes('2026-12-26 root provenance resolved') &&
   nextTasks.includes('actual `gui/FrameBase/Main_Frame.gui` resource/tree') &&
   nextTasks.includes('Do not repeat RCX identity investigation'),
   'active G01 queue must resume from the missing Main_Frame resource rather than repeat root identification');
ok(frontier.includes('## 34. Main_Frame path resolver mechanics and the nine SubLobbyFrame control lookups') &&
   frontier.includes('0x141D22C68') &&
   frontier.includes('0x1416DBE20') &&
   frontier.includes('parent+0x88') &&
   frontier.includes('parent+0x98') &&
   frontier.includes('child+0x60') &&
   frontier.includes('child+0x78'),
   'frontier must preserve the slash tokenizer and existing-child lookup mechanics');
ok(frontier.includes('SubLobbyFrame/CooperationRoomBtn') &&
   frontier.includes('0x14123CB6F') &&
   frontier.includes('SubLobbyFrame/EventChannelBtn') &&
   frontier.includes('0x14123CCCF') &&
   frontier.includes('NormalTRKPopupBtn'),
   'frontier must retain all nine Main_Frame control lookup sites and correct CooperationRoomBtn address');
ok(native.includes('## 21. 2026-12-26 — Main_Frame child-path traversal') &&
   native.includes('CHANNEL_INFO_DESC_EVENT') &&
   native.includes('0x1416D4610') &&
   native.includes('not callback-registration proof'),
   'native trace must separate EventChannelBtn presentation/state consumers from callback registration');
ok(status.includes('2026-12-26 — Main_Frame child lookup') &&
   status.includes('does not create a missing GUI node') &&
   status.includes('CHANNEL_INFO_DESC_EVENT'),
   'Control Separation must preserve the static resolver boundary and button consumer caveat');
ok(nextTasks.includes('2026-12-26 resolver algorithm + control inventory') &&
   nextTasks.includes('SubLobbyFrame` must be found before `EventChannelBtn') &&
   nextTasks.includes('not callback-binding proof'),
   'active task queue must resume from the exact Main_Frame child-walk result, not root identity research');
ok(frontier.includes('## 35. Lobby-root auxiliary controls and the EventChannelBtn false-to-true state sequence') &&
   frontier.includes('0x14123CE8F') &&
   frontier.includes('0x14123CEEF') &&
   frontier.includes('`+0xEF0`') &&
   frontier.includes('`+0xEF8`'),
   'frontier must distinguish the two keyed Lobby-root controls from Main_Frame SubLobbyFrame controls');
ok(frontier.includes('0x141244960') &&
   frontier.includes('0x141243015') &&
   frontier.includes('0x1412449E0') &&
   frontier.includes('0x141243088') &&
   frontier.includes('control byte `+0x1FF`'),
   'frontier must preserve the native EventChannelBtn false-to-true state sequence and its exact callsites');
ok(native.includes('## 22. 2026-12-26 — Separate Lobby-root controls') &&
   native.includes('not click-callback proof') &&
   native.includes('0x141244960') &&
   native.includes('0x1416D4610(true)'),
   'native trace must separate state transitions from the still-open visible click registration');
ok(status.includes('2026-12-26 — EventChannelBtn handler state reset') &&
   status.includes('false → true state update') &&
   status.includes('not proof of the visible ImageButton'),
   'Control Separation must state the proven handler state transition without overclaiming input binding');
ok(nextTasks.includes('2026-12-26 selected-control state trace') &&
   nextTasks.includes('not registration proof') &&
   nextTasks.includes('NpcMatchModeChannelBtn'),
   'active G01 queue must retain the distinct Lobby-root controls and state/callback boundary');
ok(frontier.includes('## 36. Qualify the state setter\'s notification path') &&
   frontier.includes('[control+0x1FF]') &&
   frontier.includes('[control+0x1F8]` with `2`') &&
   frontier.includes('notification work is conditional'),
   'frontier must distinguish the unconditional state-byte write from conditional parent/child notifications');
ok(native.includes('## 23. 2026-12-26 — State setter notification is conditional') &&
   native.includes('0x1416D46A4–0x1416D46AB'),
   'native trace must preserve the exact conditional virtual notification callsite');
ok(status.includes('Qualification: state-byte write vs parent notification') &&
   status.includes('proves the byte writes') &&
   status.includes('not that every setter invocation triggers a virtual notification'),
   'status report must not overclaim unconditional notification from a setter call');
console.log('R188607 Event Channel selector evidence-boundary acceptance: PASS');
console.log('INFO: static report guard only; visible click, selected row, live TypeID47 activation and Client behavior remain unverified.');


ok(parserTrace.includes('## 7. Parser storage and dual-index lifetime') &&
   parserTrace.includes('Temporary order tree') &&
   parserTrace.includes('0x14105886F') &&
   parserTrace.includes('0x28') &&
   parserTrace.includes('Persistent TypeID-keyed RB-tree sentinel'),
   'parser trace distinguishes temporary order tree, flattened vector and persistent TypeID tree');
ok(parserTrace.includes('## 8. Event Channel child builder consumes the flattened vector') &&
   parserTrace.includes('0x1410620D0') &&
   parserTrace.includes('0x141243039') &&
   parserTrace.includes('0x141058C50') &&
   parserTrace.includes('0x141059330'),
   'parser trace identifies builder vector consumer, root guard, preflight and factory');
ok(parserTrace.includes('Name-keyed child-context association map') &&
   parserTrace.includes('0x141063960') &&
   parserTrace.includes('0x14106235F') &&
   parserTrace.includes('0x70-byte nodes'),
   'parser trace describes child name-to-TypeID/control association map');
ok(parserTrace.includes('Selected-name second phase') &&
   parserTrace.includes('0x141059540') &&
   parserTrace.includes('0x1416D4610(true)') &&
   parserTrace.includes('childContext+0x40'),
   'parser trace preserves selected-name dispatcher and setter boundary');
ok(parserTrace.includes('does not show which visible ImageButton generated the selected name') &&
   parserTrace.includes('producer/writer of selected name'),
   'parser trace keeps selected-name producer and mouse callback unresolved');
ok(native.includes('## 27. 2026-12-26 — EventChannelListInfo vector, child map and selected-name activation') &&
   native.includes('0x141063960') &&
   native.includes('0x141062ED0') &&
   native.includes('0x141062651'),
   'Native NameDispatch preserves two-phase child builder and selection activation');
ok(frontier.includes('## 42. 2026-12-26 — Native EventChannelListInfo consumer and selected-name activation traced') &&
   frontier.includes('child-context +0x40') &&
   frontier.includes('0x141062ED0') &&
   frontier.includes('writer/producer of selected-name string'),
   'Frontier resumes from the selected-name producer, not parser mapping');
ok(nextTasks.includes('G01 vector consumer and selected-name producer frontier') &&
   nextTasks.includes('selected-name string +0x40') &&
   nextTasks.includes('visible EventChannelBtn callback registration'),
   'NEXT_TASKS prioritizes selected-name writer and real GUI event edge');

ok(parserTrace.includes('## 10. 2026-12-27 — Lobby selector-code storage and the two Event Channel activation routes') &&
   parserTrace.includes('Getter `0x140CA0E90` does **not** call the PRNG') &&
   parserTrace.includes('storage slot is randomized on write') &&
   parserTrace.includes('0x141059CEB') &&
   parserTrace.includes('0x14123F8A5') &&
   parserTrace.includes('0x141243039'),
   'parser trace distinguishes randomized-slot storage, TypeID47 state refresh and visible click route');
ok(native.includes('## 28. 2026-12-27 — State-refresh selector code is randomized-slot storage') &&
   native.includes('0x141059CD0') &&
   native.includes('0x14123F81E') &&
   native.includes('EDX=0') &&
   native.includes('EDX=1'),
   'Native NameDispatch preserves the distinct manager refresh and EventChannelBtn click paths');
ok(frontier.includes('## 43. 2026-12-27 — Randomized-slot selector state and dual Event Channel activation routes') &&
   frontier.includes('not a time bucket') &&
   frontier.includes('selected-name second phase') && frontier.includes('child-context state +0x40') &&
   frontier.includes('0x1410629C0') && frontier.includes('0x14124322C'),
   'Frontier supersedes random-pool/time-bucket interpretations and preserves the open input edge');
ok(selector.includes('## 11.5 Internal selector-state store — not a schedule or random channel picker') &&
   selector.includes('0x1419FFE40') &&
   selector.includes('0x55') &&
   selector.includes('persistent catalogue tree'),
   'selector parameter report avoids schedule/random-picker interpretation');
ok(nextTasks.includes('G01 follow-up: source-aware raw193 diagnostics and Atelier root-resource closure') &&
   nextTasks.includes('effective PartyType at activation') &&
   nextTasks.includes('raw2170 command4') &&
   nextTasks.includes('Do not invent ACKs'),
   'NEXT_TASKS prioritizes the current Event Page root-cause discriminator over stale selector RE tasks');
ok(continuity.includes('Latest G01 continuation: source provenance and root GUI file closure') &&
   continuity.includes('PartyType comparator: Client +0x9788') &&
   continuity.includes('raw2170 command4'),
   'AI Continuity resumes from the current Event Page gate/resource frontier');
ok(worklog.includes('G01 raw193 diagnostic source provenance + Atelier GUI reference audit') &&
   worklog.includes('No evidence that raw2169 Group23 ACK5') &&
   worklog.includes('same-session Type47 raw2170 command4 emission'),
   'AI Worklog preserves current root-cause evidence and avoids synthetic parent-page ACKs');


const separatedCallbacks = frontier.includes('## 46. 2026-12-27 — Separate GUI named-control callbacks') &&
  frontier.includes('CGUIControl+0x460') &&
  frontier.includes('CGUIControl') &&
  frontier.includes('0x1416D9F80') &&
  frontier.includes('0x1416DA030') &&
  frontier.includes('EventChannelBtn') &&
  frontier.includes('bounded negative result');
ok(separatedCallbacks,
   'Frontier must keep the +0x460 event-source listener vector separate from named-control +0x1E0 callables');
ok(frontier.includes('0x14100DD1A') && frontier.includes('0x14100DD3F') &&
   frontier.includes('0x14100DD64') && frontier.includes('0x14100DD89') &&
   frontier.includes('0x140031440') && frontier.includes('0x140031B04'),
   'Frontier must preserve the four child input dispatch callsites and both broadcaster routes');
ok(nextTasks.includes('callback-container separation') &&
   continuity.includes('named-control callback vs event-source listener distinction') &&
   worklog.includes('G01 callback container separation'),
   'NEXT_TASKS, continuity and worklog must resume from the listener-registration proof boundary');
