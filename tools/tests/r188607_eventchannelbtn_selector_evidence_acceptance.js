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
const native = read('reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md');
const selector = read('reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md');
const matrix = read('reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md');
const gate = read('reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md');
const nextTasks = read('.ai/NEXT_TASKS.md');
const frontier = read('reports/R188607/R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md');

ok(status.includes('native `CTRLobbyUI::onButtonClick` exact-name branch activates/shows the dedicated `LobbyChannelDlgEvent.gui` child'),
   'status report must state the statically proven native child-dialog activation edge');
ok(status.includes('visible ImageButton → native callback registration') &&
   status.includes('selected-row callback') && status.includes('are not proven'),
   'status report must keep visible-control registration and selector-row handoff unresolved');
ok(status.includes('descriptor-loader/factory/TypeID47-context architecture') &&
   status.includes('does **not** establish that the missing `LobbyChannelDlgEvent.gui` actually declares a TypeID47 descriptor'),
   'status report must distinguish factory/dispatch capability from actual descriptor contents');
ok(!status.includes('This is the proven EventChannelBtn → catalogue Type47 → 2025 Atelier page path.'),
   'stale full EventChannelBtn-to-Type47 path claim must not return');
ok(!status.includes('- EventChannelBtn → Type 47 selection → `CTRWinterChannel2025Dlg` construction/activation: **confirmed by static Client code path**.'),
   'verification boundary must not promote the independent factory path into a proven row selection');

ok(native.includes('Branch activates `LobbyChannelDlgEvent.gui` child through mode 2'),
   'native trace must preserve the mode-2 selector child activation evidence');
ok(native.includes('Visible ImageButton → resolved pointer → callback registration') &&
   native.includes('Dialog row population / selected-row callback') &&
   native.includes('Not proven'),
   'native trace must retain the unresolved UI registration and row-selection edges');
ok(native.includes('Actual `LobbyChannelDlgEvent.gui` contains TypeID47 descriptor') &&
   native.includes('Unverified; resource absent from Research snapshot'),
   'native trace must keep TypeID47 presence in the missing descriptor file unverified');
ok(selector.includes('actual child descriptor rows, including whether it declares TypeID47') &&
   selector.includes('cannot yet be verified from the checked-in resource tree'),
   'selector parameter report must retain the missing-resource boundary');

ok(matrix.includes('actual `LobbyChannelDlgEvent.gui` descriptor rows') &&
   matrix.includes('selected-row callback that invokes the TypeID47 route remain unproven'),
   'Feature Request Matrix must preserve the unresolved visible selector-to-TypeID47 path');
ok(!matrix.includes('The top-level `EventChannelBtn` → catalogue Type47 → `CTRWinterChannel2025Dlg` path includes a TeamIndex gate') &&
   !matrix.includes('After the TeamIndex gate passes'),
   'stale TeamIndex-as-Type47-gate path claim must not return');
ok(matrix.includes('147 < CNetClientManager+0x9788 < 150') &&
   matrix.includes('TeamIndex1=148') &&
   matrix.includes('is not the operand of the Type47 PartyType comparator'),
   'Feature Request Matrix must distinguish PartyType gate input from TeamIndex1 room-resource value');
ok(gate.includes('TeamIndex1') && gate.includes('strict comparison') &&
   gate.includes('does not prove that every user\'s final manager field must be 148'),
   'parameter report must retain source-based PartyType/TeamIndex distinction');
ok(nextTasks.includes('Static disassembly now proves that the `CTRLobbyUI::onButtonClick` exact-name branch for `EventChannelBtn` activates/shows `LobbyChannelDlgEvent.gui`') &&
   nextTasks.includes('actual child GUI descriptor (including a TypeID47 record), selector-row population and row-click callback linking to TypeID47 are not proven') &&
   !nextTasks.includes('Separately, catalogue selection `2025Atelier,45,47` → Type47 factory → `CTRWinterChannel2025Dlg` construction/activation is proven.'),
   'active NEXT_TASKS must preserve the current native-dialog proof and unresolved visible selector handoff');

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
   nextTasks.includes('does not bind EventChannelBtn'),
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
console.log('R188607 Event Channel selector evidence-boundary acceptance: PASS');
console.log('INFO: static report guard only; visible click, selected row, live TypeID47 activation and Client behavior remain unverified.');

