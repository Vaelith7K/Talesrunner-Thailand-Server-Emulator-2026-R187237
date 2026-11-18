$ErrorActionPreference = 'Stop'
$asm = [Reflection.Assembly]::LoadFrom('D:\TRTH_SERVER_20261028-main\bin\AgentServer.exe')
function F($t,$n){ $asm.GetType($t).GetField($n,'Static,Public,NonPublic,Instance').GetValue($null) }

$conf = 'AgentServer.Conf'
"EnableRxTranslation   = " + (F $conf 'EnableRxTranslation')
"EnableTxTranslation   = " + (F $conf 'EnableTxTranslation')
"ProtocolDebug         = " + (F $conf 'ProtocolDebug')
"ProtocolCaptureFullBody = " + (F $conf 'ProtocolCaptureFullBody')
"ProtocolCaptureMaxBytes = " + (F $conf 'ProtocolCaptureMaxBytes')
"ProtocolDumpMaxFileBytes= " + (F $conf 'ProtocolDumpMaxFileBytes')
"ProtocolDumpKeepRotations= " + (F $conf 'ProtocolDumpKeepRotations')
"ClientProfileId       = '" + (F $conf 'ClientProfileId') + "'"

$tbl = $asm.GetType('AgentServer.Structuring.Opcode.R187237OpcodeTable')
function T($n){ $tbl.GetField($n,'Static,Public').GetValue($null) }
"All manifest rows     = " + (T 'All').Count
"ApprovedRxEntries     = " + (T 'ApprovedRxEntries').Count
"ApprovedTxEntries     = " + (T 'ApprovedTxEntries').Count

$prof = $asm.GetType('AgentServer.Structuring.Opcode.ProtocolProfile')
# Create gained a fourth parameter when the broad test table arrived, so the three-argument
# overload now has to be named or GetMethod reports an ambiguous match.
$create = $prof.GetMethod('Create', [Type[]]@([string], [bool], [bool]))
$snap = $create.Invoke($null, @([string](F $conf 'ClientProfileId'), $false, $false))
"profile.Create(..,false,false).Rx.Count = " + $snap.Rx.Count
"profile.Create(..,false,false).Tx.Count = " + $snap.Tx.Count
"profile.Disabled.Tx.Count = " + $prof.GetField('Disabled','Static,Public').GetValue($null).Tx.Count

"EnableBroadSystemMappings (compiled default) = " + (F $conf 'EnableBroadSystemMappings')
$broad = $asm.GetType('AgentServer.Structuring.Opcode.BroadTestMappingSet')
function B($n){ $broad.GetProperty($n).GetValue($null) }
$rxBroad = B 'RxEntries'; $txBroad = B 'TxEntries'
"BroadTestMappingSet.RxEntries       = " + $rxBroad.Count
"BroadTestMappingSet.TxEntries       = " + $txBroad.Count
"BroadTestMappingSet.ExcludedRxCount = " + (B 'ExcludedRxCount')
"BroadTestMappingSet.ExcludedTxCount = " + (B 'ExcludedTxCount')
# Constructing the broad profile is itself the guard test: the resolvers throw on an ambiguous or
# chained map, and that construction happens per connection at ClientConnection.cs:98.
$create4 = $prof.GetMethod('Create', [Type[]]@([string], [bool], [bool], [bool]))
$bsnap = $create4.Invoke($null, @([string](F $conf 'ClientProfileId'), $true, $true, $true))
"broad profile Rx.Resolve(1456) = " + $bsnap.Rx.Resolve([uint16]1456)
"broad profile Tx.Resolve(1071) = " + $bsnap.Tx.Resolve([uint16]1071)
"broad profile Rx.Resolve(217)  = " + $bsnap.Rx.Resolve([uint16]217)
# Every demanded pair has to survive into the compiled resolver, so each one is read back here rather
# than asserted from the source file. The lists are internal and are fetched by reflection on purpose:
# a hardcoded copy in this script would only prove the script agrees with itself.
$demandRx = F 'AgentServer.Structuring.Opcode.BroadTestMappingSet' 'DemandedRxPairs'
$demandTx = F 'AgentServer.Structuring.Opcode.BroadTestMappingSet' 'DemandedTxPairs'
"demanded pairs compiled in     = RX " + $demandRx.Count + " / TX " + $demandTx.Count
$holdRx = 0; foreach ($e in $demandRx) { if ($bsnap.Rx.Resolve([uint16]$e.Key) -eq [uint16]$e.Value) { $holdRx++ } }
$holdTx = 0; foreach ($e in $demandTx) { if ($bsnap.Tx.Resolve([uint16]$e.Key) -eq [uint16]$e.Value) { $holdTx++ } }
"demands resolving as shipped   = RX " + $holdRx + "/" + $demandRx.Count + " / TX " + $holdTx + "/" + $demandTx.Count
foreach ($e in $demandRx) { "  Rx.Resolve(" + $e.Key + ") = " + $bsnap.Rx.Resolve([uint16]$e.Key) }
foreach ($e in $demandTx) { "  Tx.Resolve(" + $e.Key + ") = " + $bsnap.Tx.Resolve([uint16]$e.Key) }
function Has($list,$k,$v){ $hit = $false; foreach ($e in $list) { if ($e.Key -eq $k -and $e.Value -eq $v) { $hit = $true } }; $hit }
$rxLost = @((T 'ApprovedRxEntries') | Where-Object { -not (Has $rxBroad $_.Key $_.Value) })
$txLost = @((T 'ApprovedTxEntries') | Where-Object { -not (Has $txBroad $_.Key $_.Value) })
"approved RX displaced by broad = " + $rxLost.Count
"approved TX displaced by broad = " + $txLost.Count

$op = $asm.GetType('AgentServer.Structuring.Opcode.Opcodes')
$vals = [Enum]::GetValues($op) | ForEach-Object { [int]$_ } | Sort-Object -Unique
$dis = $prof.GetField('Disabled','Static,Public').GetValue($null)
$badRx = @(); $badTx = @()
foreach ($v in $vals) {
  if ($dis.Rx.Resolve([uint16]$v) -ne [uint16]$v) { $badRx += $v }
  if ($dis.Tx.Resolve([uint16]$v) -ne [uint16]$v) { $badTx += $v }
}
"distinct enum values probed = " + $vals.Count
"identity violations Rx      = " + $badRx.Count
"identity violations Tx      = " + $badTx.Count
"eServer_LEVEL_UP_ME_ACK     = " + [int]$op.GetField('eServer_LEVEL_UP_ME_ACK').GetValue($null)
"eServer_GET_EXP_ACK         = " + [int]$op.GetField('eServer_GET_EXP_ACK').GetValue($null)

$room = [Reflection.Assembly]::LoadFrom('D:\TRTH_SERVER_20261028-main\bin\RoomServer.exe')
$ro = $room.GetType('RoomServer.Structuring.Opcode.Opcodes')
"Room eServer_LEVEL_UP_ME_ACK = " + [int]$ro.GetField('eServer_LEVEL_UP_ME_ACK').GetValue($null)
"Room eServer_GET_EXP_ACK     = " + [int]$ro.GetField('eServer_GET_EXP_ACK').GetValue($null)
$ri = $room.GetType('RoomServer.Structuring.Opcode.RoomOpcodes')
"Room RoomOpcodes members     = " + [Enum]::GetValues($ri).Count
"Room eRoom_UPDATE_AVATAR_INFO= " + [int]$ri.GetField('eRoom_UPDATE_AVATAR_INFO').GetValue($null)
$wrap = $room.GetType('TRCommon.Protocol.eRoomAgentProtocol')
"Room eRoomAgentProtocol members = " + [Enum]::GetValues($wrap).Count
"Room eRoomAgentProtocol_WRAP_ROOM_REQ = " + [int]$wrap.GetField('eRoomAgentProtocol_WRAP_ROOM_REQ').GetValue($null)

$nm = [Reflection.Assembly]::LoadFrom('D:\TRTH_SERVER_20261028-main\packages\NetMsg.dll')
$rmp = $nm.GetType('NetMsg.Room.RMProtocol')
"NetMsg RMProtocol members      = " + [Enum]::GetValues($rmp).Count
"NetMsg RMProtocol underlying   = " + [Enum]::GetUnderlyingType($rmp).Name
"NetMsg RMProtocol max          = " + (([Enum]::GetValues($rmp) | ForEach-Object { [int]$_ } | Measure-Object -Maximum).Maximum)
"NetMsg AG_TO_RM_TO_User        = " + [int]$rmp.GetField('AG_TO_RM_TO_User').GetValue($null)
"NetMsg AG_TO_RM_TO_User_OnlyMe = " + [int]$rmp.GetField('AG_TO_RM_TO_User_OnlyMe').GetValue($null)

$awrap = $asm.GetType('TRCommon.Protocol.eRoomAgentProtocol')
"Agent eRoomAgentProtocol members = " + [Enum]::GetValues($awrap).Count
"Agent eRoomAgentProtocol_WRAP_ROOM_REQ = " + [int]$awrap.GetField('eRoomAgentProtocol_WRAP_ROOM_REQ').GetValue($null)
$arom = $asm.GetType('AgentServer.Structuring.Opcode.RoomOpcodes')
"Agent RoomOpcodes members      = " + [Enum]::GetValues($arom).Count
"Agent eRoom_UPDATE_AVATAR_INFO = " + [int]$arom.GetField('eRoom_UPDATE_AVATAR_INFO').GetValue($null)
