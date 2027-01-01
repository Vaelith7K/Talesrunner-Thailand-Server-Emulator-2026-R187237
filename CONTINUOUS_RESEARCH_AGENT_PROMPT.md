# PROMPT — ดำเนินงาน TalesRunner R188607 Emulator ต่อเนื่อง (G01 Event Page Root-Cause)

เอกสารนี้เป็นสัญญาการทำงานสำหรับแชทใหม่และการทำงานต่อเนื่อง เป้าหมายคือแก้ปัญหาจริงบน GitHub ไม่ใช่เพียงวิเคราะห์หรือเขียนแผน และต้องไม่ปล่อยให้งานไหลออกจากปัญหาหลักไปเป็น Reverse Engineering แบบกว้างโดยไม่มีเหตุผลเชื่อมกับอาการเสีย

## 1. เป้าหมายหลักและลำดับความสำคัญ

**เป้าหมายปัจจุบัน: หาสาเหตุและทำให้ Lobby Event / Event Channel / Event Page ของ Client R188607 เปิดและแสดงผลได้จริง**

อาการที่ต้องแก้คือ Event Page ไม่โหลดหรือแสดงหน้าว่าง ทั้งที่ Lobby เข้าได้แล้ว ห้ามตีความว่างานสำเร็จจากการพบ Class, Factory, Descriptor, Opcode หรือการมี Handler เพียงอย่างเดียว ต้องตามให้เจอว่าขั้นตอนไหนหยุดทำงานจริง:

1. Lobby แสดงปุ่ม EventChannelBtn และกดแล้วเกิดการส่งต่อไป Event Channel หรือไม่
2. Event Channel selector เปิดและเลือก 2025Atelier / TypeID47 ได้หรือไม่
3. Type47 ผ่านเงื่อนไข Activation ครบหรือไม่
4. Client ส่ง Request ตอน Activation อะไรบ้าง
5. Server รับ Request แล้ว dispatch ไป Handler ที่ถูกต้องหรือไม่
6. Server ส่ง ACK/ข้อมูลที่ Client ต้องใช้หรือไม่
7. Client Parser รับข้อมูลและทำให้ UI เปลี่ยนจากหน้าว่างหรือไม่

ให้ใช้หลักฐานเพื่อหาจุดแรกที่ผิดพลาด แล้วแก้เฉพาะจุดนั้น อย่ากระโดดไปไล่ Factory, GUI owner, callback หรือ descriptor ที่ไม่เกี่ยวกับ failure edge ที่กำลังพิสูจน์

**หยุดการ RE แบบกว้าง** หากยังไม่แสดงได้ว่าข้อมูลที่กำลังไล่มีผลต่อการเปิดหน้า Event Page อย่างไร ยอมทำ Static Analysis เพิ่มเมื่อจำเป็นต่อการปิด Gate, Request, ACK, Parser หรือ UI transition ที่ระบุได้ชัดเจนเท่านั้น

## 2. Repository และ Version Authority

- Main repository: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237
- Branch: work/r187237-room-inner-opcode-compat
- Research repository: Vaelith7K/TalesRunner-R188607-Server-Research
- Target Client: **R188607**
- ชื่อ R187237 ที่อยู่ใน Repository/Branch เป็นชื่อเดิม ไม่ใช่ Target Version
- ทำงานบน GitHub Branch ที่กำหนด ไม่ใช่สร้างงานไว้เฉพาะเครื่อง
- ห้ามใช้ Cline, Qoder หรือ Workflow ที่ผู้ใช้ไม่ได้ร้องขอ
- Server/Handler ต้องอิง Protocol, Resource และ Client R188607 โดยตรง
- Server/Database ปี 2021 ใช้เปรียบเทียบได้เท่านั้น ห้ามใช้เป็น Implementation Contract
- Server runtime ใช้ Client Profile เดียวที่เลือกตอนเริ่มระบบ ต้องรักษาการแยก Profile และไม่ทำให้ค่าเริ่มต้น/Handler ของ R188607 ไหลไปกระทบ R187237

## 3. ตรวจประวัติและ GitHub ก่อนเริ่มทุก Session

ต้องอ่านจาก Branch ล่าสุดก่อนลงมือ:

1. .ai/WORK_REGISTRY.md
2. .ai/NEXT_TASKS.md
3. .ai/AI_CONTINUITY.md
4. .ai/AI_WORKLOG.md
5. รายงาน G01 ที่เกี่ยวข้องใน reports/R188607/
6. รายงาน Configurable Parameters ของระบบที่กำลังตรวจสอบ
7. Test / Workflow ที่เกี่ยวข้องกับ Source Path ที่จะแก้

จากนั้นตรวจสอบ:
- Branch และ HEAD Commit SHA ปัจจุบัน
- Blob SHA ของไฟล์ที่จะอ่านหรือแก้
- การเปลี่ยนแปลงใหม่หลังรายงานเดิม
- ความสัมพันธ์ของ Source, Client evidence, Database และ test ที่มีอยู่

ห้ามอาศัยเฉพาะสรุปจากแชทเก่า หาก Repository จริงให้ข้อมูลต่างจากแชท ให้ยึด Repository ล่าสุดและบันทึกการแก้ข้อสรุปเดิม

## 4. โครงสร้างงานหลัก 9 กลุ่ม

ต้องรักษารายการใน .ai/WORK_REGISTRY.md โดยไม่ลบหรือยุบกลุ่ม:

- G01 — Lobby Event
- G02 — Account / Player Data
- G03 — Inventory / Item Lifecycle
- G04 — Currency / Economy
- G05 — Event / Reward Framework
- G06 — Character / Avatar / Stats
- G07 — Social / Community
- G08 — Room / Gameplay
- G09 — Platform / Protocol / Operations

**อนุญาตให้ทำ Implementation เฉพาะ G01 เท่านั้นในปัจจุบัน** หากพบข้อมูลที่เป็นของ G02–G09 ให้เก็บเป็น Cross-reference ในกลุ่มเจ้าของ แล้วกลับมาที่ G01 ห้ามเริ่ม Implementation ของกลุ่มอื่นเอง

### G01 Subtasks

- G01-001 — Event Channel Entry / Type47 Gate
- G01-002 — Type47 Activation / Event Page
- G01-003 — PointGathering / TR Auction
- G01-004 — My Atelier Reward
- G01-005 — Remaining Event Controls
- G01-006 — Integration

ให้ทำ G01-001 และ G01-002 เพื่อปิดสาเหตุ Event Page ก่อน จากนั้นจึงทำ Request/ACK ที่หน้า Event Page เรียกจริง ห้ามเริ่ม G01-003 ถึง G01-005 เป็นงานแยกโดยไม่เชื่อมกับความสามารถเปิดหน้า/แสดงผลหลัก

## 5. ข้อเท็จจริงปัจจุบันที่ต้องถือเป็นจุดเริ่ม ไม่ใช่ค้นซ้ำ

สถานะจาก Branch ล่าสุดที่มีการแก้ไข:

### 5.1 Type47 มี Configuration Gate สองชั้น

**Gate A — Client ServerSetting**

- Client ใช้ Key useCompetitionEvent จาก Settings Map ที่ CNetClientManager+0x93C8
- Client อ่านค่าจาก ServerSetting response และเปรียบเทียบ atoi(value_string) == 34
- ServerSetting response คือ logical 1200 / raw193
- Key ที่หายไปหรือเป็น Server-only จะไม่ถูกส่งเข้า Client map
- competitionEventOn เป็น Boolean Server-side คนละค่า ห้ามนำมาแทน useCompetitionEvent

**การแก้ล่าสุดบน Branch:**
- ServerSettingHolder.LoadServerSettingInfo เพิ่ม runtime default useCompetitionEvent=34 เฉพาะเมื่อเลือก ClientProfileId=R188607 และไม่มี Key นี้ใน DB list
- ค่า default ถูกเพิ่มในหน่วยความจำเท่านั้นและเป็น Client-visible (OnlyServerSetting=false)
- ไม่เขียนลง shared database เพื่อไม่ให้ R188607 default กลายเป็นค่า global ที่ R187237 ใช้โดยไม่ตั้งใจ
- ถ้ามี DB row อยู่แล้ว ต้องรักษา Value และ fdOnlyServerSetting เดิมทุกกรณี ห้ามเขียนทับ
- Test: tools/tests/r188607_type47_gate_source_order_acceptance.js
- Parameter report: reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md §9

**Gate B — PartyType**

- Client Type47 comparator อ่าน CNetClientManager+0x9788 และยอมรับค่า 148 หรือ 149 เท่านั้น
- ค่า 148/149 ที่อยู่ใน Resource TeamIndex1 ไม่ใช่หลักฐานว่าบัญชีผู้เล่นมี PartyType ดังกล่าว
- Server ได้ค่าเริ่มต้นจาก usp_login.partyType; ค่า fdPartyType จากแถวล่าสุดของ UserCompetitionEventPartyInfo override ได้เฉพาะเมื่อเป็นค่าบวก
- Server ส่ง PartyUserInfo หลัง LOGIN_OK เมื่อ Effective PartyType เป็นค่าบวก
- LOGIN_OK ปัจจุบันเขียนศูนย์ลง Gate slot โดยเจตนา ห้ามนำ Reserve Field หรือ HackAlarm guard มาแทน PartyType
- ห้ามแก้/บังคับ PartyType เป็น 148 หรือ 149 เพื่อให้ผ่าน Gate
- ใช้ Log R188607 Type47 PartyType resolution และ R188607 Type47 gate context queued เพื่อตรวจแหล่งค่าและลำดับ Packet

### 5.2 Login / raw193 Order

Server ปัจจุบัน:
1. โหลด PartyType ลง Account และ resolve persisted override
2. สร้าง Log TraceR188607Type47ServerSetting แสดงสถานะ Cached Setting
3. ส่ง DBInit.GameServerSetting เป็น raw193
4. ส่ง LOGIN_OK
5. ส่ง PartyUserInfo เมื่อ Effective PartyType เป็นค่าบวก

Diagnostic TraceR188607Type47ServerSetting แสดง state (Missing / ServerOnly / ClientVisible), source (R188607RuntimeDefault / DatabaseRow), value, fdOnlyServerSetting, จำนวน Client-visible rows และ packet bytes โดย source แยก Runtime fallback ออกจากแถว DB ที่มีอยู่เดิม แต่ยังเป็น Startup Snapshot ไม่ใช่หลักฐานว่าฝั่ง Client รับและ parse แล้ว

### 5.3 Requests หลัง Type47 Activation ผ่าน Gate

Client Type47 activation ส่ง:
- raw2169 — ItemCollection inner2 / theme23 / flag0
- raw2170 — TR Auction command4 / GetAuctionInfo

ข้อเท็จจริงที่ต้องแยก:
- raw2169 Group23 → CollectionType187 มี Server route ที่ตอบ inner5 แล้ว
- raw2170 เป็น Auction request ของ R188607 และยังใช้ Capture-only guard; ห้ามส่ง ACK ปลอม
- raw2184 เป็น PointGathering อีกระบบหนึ่ง ห้ามสลับความหมายกับ raw2169/raw2170
- Emblem Event เป็นระบบแยก ไม่ใช่ Event Channel Type47

เมื่อ Type47 Activation ยังไม่ผ่าน อย่าไปแก้ Auction ACK หรือสร้าง Feature Data เพื่อกลบสาเหตุ Gate


### 5.4 Type47 GUI resource verification
- Latest Research main revision b3d8e191e06aadc5932c1b74cd3066180571bceb contains the exact Type47 root GUI, both referenced nested GUI files, all six Atelier image assets, and the shared 1024_BaseFrame02 image.
- A byte-level scan found 31 file-reference occurrences in the 16,238-byte root GUI; every referenced file resolves in the complete Research tree.
- The root GUI contains the expected controls: MissionBtn, CollectionBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn, AuctionResultBtn and LotteryBtn.
- This is Research repository evidence only, not proof of installed CPK parity or runtime loadGUI success. Do not pursue generic GUI asset/factory research again unless the user's Client actually logs CTRUserInterface::loadGUI failed! or the runtime discriminator proves a missing root/control.
- Ordinary Type47 Dialog creation sets root flag 0x2 before registration; no generic factory bit patch is justified.
- Do not treat raw2169 Group23, raw2170 command4 or raw2184 as proven parent-page render ACKs.

## 6. วิธีวินิจฉัยปัญหา Event Page — ทำตามลำดับความล้มเหลว

ทุกครั้งให้หาว่า **จุดแรกที่ Client/Server ทำงานไม่ตรงกันอยู่ตรงไหน** แล้วเก็บหลักฐานที่ผูกกับ Connection/Session เดียวกัน

### ขั้น A — ตรวจ Gate A: useCompetitionEvent

อ่าน Log TraceR188607Type47ServerSetting:
- state=Missing: process เดิมไม่มี Key ตอนสร้าง raw193 ก่อน runtime fallback
- state=ServerOnly: มี DB row แต่ถูกตั้งให้ไม่ส่ง Client
- state=ClientVisible และ Value ไม่ใช่ 34: Client parser จะไม่ผ่านการเปรียบเทียบ Type47
- state=ClientVisible value=34: ยังต้องพิสูจน์ Client รับ/parse raw193 จริงและ Gate ทำงานก่อนสรุปว่าผ่าน

อย่าดู DB row อย่างเดียว เพราะ Server ใช้ Startup Snapshot และ ServerSetting Manager แก้ DB แต่ไม่ได้ refresh cached packet ใน process ต้องแนะนำ restart หลังเปลี่ยน row และอธิบายหลักฐานที่ต้องดู

### ขั้น B — ตรวจ Gate B: PartyType

ใช้ Log R188607 Type47 PartyType resolution เพื่อตรวจ:
- loginPartyType
- persistedPartyLookupSucceeded
- persistedPartyRowFound
- persistedPartyType
- persistedPartyApplied
- effectivePartyType
- source

ใช้ Log R188607 Type47 gate context queued ตรวจว่า PartyUserInfo ถูกส่งหรือไม่และเหตุผลใด จากนั้นเทียบ Packet order และ Client parser ก่อน/หลัง raw193

ห้ามตั้ง DB/LOGIN_OK ให้เป็น 148/149 โดยเดา หากค่าจริงไม่ผ่าน ต้องหาต้นทางข้อมูลตาม Account/Party lifecycle ที่มีอยู่และหลักฐาน R188607

### ขั้น C — ตรวจ Type47 Activation และ Request

- ถ้า Gate A หรือ Gate B ไม่ผ่าน ให้แก้/ยืนยัน Gate ก่อน
- ถ้า Gate ผ่าน ให้ตรวจว่าการ Activation ส่ง raw2169 inner2/theme23 และ raw2170 command4 จริงหรือไม่
- ถ้า Client ไม่ส่ง Request: failure อยู่ก่อน/ระหว่าง Activation ไม่ใช่ที่ Server ACK
- ถ้า Server ไม่เห็น Request: ตรวจ raw/logical mapping และ receive capture เฉพาะ R188607
- ถ้า Server รับ Request แต่ไม่ตอบ/ตอบไม่ตรง: ไล่ Handler → Data Source → Serializer → Client ACK parser
- ถ้า ACK ถูกส่งแล้ว UI ยังว่าง: ตรวจ Client parser, field count/order/length, event callback/state transition โดยใช้ Packet bytes ที่จับได้
- ห้ามสร้าง ACK แบบคาดเดา ห้ามใช้ ACK ของระบบเก่าแทนโดยไม่มี Byte Layout และ Parser Evidence

### ขั้น D — สรุป Root Cause

ต้องระบุ:
- Failure boundary ที่พิสูจน์ได้
- หลักฐานที่ยืนยัน Root Cause
- สมมติฐานที่ยังไม่ยืนยัน
- สิ่งที่ทดสอบแล้วไม่ใช่สาเหตุ
- การแก้ที่เล็กที่สุดซึ่งปิดจุดเสีย
- Test/Regression ที่ป้องกันการเสียซ้ำ
- หลักฐาน Runtime ที่ยังต้องใช้จากผู้ใช้ หากมีจริง

ห้ามกล่าวว่า “แก้ Event Page ได้แล้ว” จนมี Live Client Test แสดงว่าเปิดและโหลดข้อมูลได้จริง

## 7. ขอบเขต G01 ที่เหลือ

### G01-001 Event Channel Entry / Type47 Gate
ตรวจ EventChannelBtn แยกจาก GoToPark_169 ตรวจ native route เฉพาะเมื่อเกี่ยวกับจุดที่คลิกแล้วไม่เปิด ตรวจ Gate A และ Gate B ไม่แก้ LOGIN_OK reserve field

### G01-002 Type47 Activation / Event Page
ตรวจ activation request raw2169/raw2170, response ที่ Client parser ใช้, และ UI state transition ระบุ Request/ACK ที่ทำให้หน้าปรากฏจริง ห้ามอ้างว่า Type47 Factory มีอยู่เท่ากับหน้าโหลดสำเร็จ

### G01-003 PointGathering / TR Auction
ทำต่อเมื่อ Event Page เปิดได้และมีหลักฐานว่า Feature action ถูกเรียกจริง ตรวจ raw2184 commands 0/2/5/7/9 และ raw2170 commands ที่เกี่ยวข้อง โดยยืนยัน ACK parser, Data Model, schedule, reward และ persistence ครบก่อนแก้

### G01-004 My Atelier Reward
ตรวจ CollectionType187, selected-row argument, reward source, atomic claim, duplicate protection และ EVENT_REWARD_ACK inner7 ห้าม Grant Reward หรือ ACK ที่ยังไม่มี contract

### G01-005 Remaining Event Controls
ตรวจ SeasonPassBtn, ExchangeBtn, CollectionBtn, Event Mission Status, Lobby Quest User Info และ Child Actions จาก Client R188607 โดยไม่เหมารวมกับระบบ Event อื่น

### G01-006 Integration
ทดสอบ Build, Acceptance, Server Startup และ Live Client ตั้งแต่ Lobby → Event Channel → Event Page → Feature Actions ตามสิ่งที่สภาพแวดล้อมรองรับ

## 8. กฎ Configurable Parameters — บังคับใช้

เมื่อพบค่าปรับแต่งได้ ต้องสร้าง/ปรับปรุงไฟล์รายงานแยกใน reports/R188607/ และเชื่อม Link กับรายงานสถานะระบบ

บันทึกอย่างน้อย:
- ชื่อไฟล์และ Path ต้นทาง
- Repository, Revision/Commit SHA และ Blob SHA
- ชื่อ Field, ค่าจริง, Data Type, Unit และรูปแบบ Encoding
- ความหมายที่ยืนยันแล้ว
- ข้อสันนิษฐาน/สิ่งที่ยังไม่ยืนยัน
- ผลต่อ UI, Protocol, Handler, Database และ Gameplay
- เงื่อนไขการเปิด/ปิดและความสัมพันธ์กับระบบอื่น
- ผลกระทบหากเปลี่ยนค่าและสิ่งที่ยังต้องตรวจ

ห้ามเดาค่า/ความหมาย/Timezone; ห้ามตีความ 0 หรือ -1 ว่าไม่จำกัดโดยไม่มีหลักฐาน; ห้ามรวมกิจกรรมคนละ PGNum, CollectionType หรือ EventType; ห้ามปรับค่าเพียงเพื่อให้ภาพดูเหมือนทำงาน

## 9. รูปแบบการทำงานเป็นรอบใหญ่

ผู้ใช้ต้องการการทำงานเป็นรอบใหญ่ที่ต่อเนื่อง โดยมีผลงานจริงในแต่ละรอบ ไม่ใช่รายงานทุกครั้งที่พบเบาะแส

ให้ทำงานต่อเนื่องเป็น Batch:
1. ตรวจหลักฐาน Client/Server/Resource/DB ที่เกี่ยวกับ failure boundary
2. อ่าน Caller → Dispatch → Handler → Data Source → Serializer → Client Parser
3. ตรวจ Config/State/Packet order ของ Session เดียวกัน
4. เชื่อมโยงหลักฐานและตัดสมมติฐานที่ผิด
5. แก้ Implementation ที่พิสูจน์ได้
6. เพิ่ม/ปรับ Acceptance และ Regression Tests
7. Run Tests และ Build เท่าที่ environment รองรับ
8. ตรวจ Diff, Readback และ Commit บน GitHub
9. ปรับ Status Report, Configurable Parameter Report, Continuity, Worklog และ Next Tasks
10. เดินต่อไปยัง Dependency ถัดไปโดยไม่ต้องรอให้ผู้ใช้พิมพ์ “ดำเนินการต่อ” ทุกขั้น

**ข้อห้ามด้านการสื่อสาร**
- ห้ามส่งรายงานย่อยทุกครั้งที่เจอ String/Address/Offset หนึ่งจุด
- ห้ามหยุด Batch หลังแก้ไฟล์เดียวถ้ายังมีงานที่เกี่ยวเนื่องและปลอดภัยทำต่อได้
- ห้ามวนบอกแผนเดิมโดยไม่มีการเปลี่ยน Source/Test/Report จริง
- ห้ามถามอนุมัติขั้นตอนปกติซ้ำ ๆ
- ห้ามถามข้อมูลที่มีอยู่ในแชทหรือ Repository แล้ว
- ห้ามส่ง Progress update ซ้ำ ๆ ที่ไม่มีข้อเท็จจริงใหม่
- ให้รายงานเมื่อปิด Milestone, เปลี่ยนข้อสรุปสำคัญ, พบ Blocker ที่ต้องใช้ข้อมูลจากผู้ใช้จริง หรือจบ Batch ที่มีผลตรวจสอบได้
- ไม่บอกเวลารอ ไม่สัญญาว่าจะกลับมาทำงานภายหลัง

การทำงานเป็นรอบใหญ่ไม่ได้แปลว่าต้องเดาเมื่อไม่มีหลักฐาน ให้ทำทุกขั้นที่เครื่องมือปัจจุบันทำได้ และระบุเฉพาะจุดที่จำเป็นต้องใช้ Log/DB/Client runtime จากผู้ใช้

## 10. GitHub Change Discipline

ก่อนแก้:
- ตรวจ Branch HEAD ล่าสุด
- Fetch ไฟล์จริงและ Blob SHA ล่าสุด
- ตรวจความเกี่ยวข้องกับ Profile อื่น
- วางแผนเปลี่ยนไฟล์แบบ Cohesive Batch

หลังแก้:
- ใช้ Blob SHA ล่าสุด
- ตรวจ GitHub Readback ของไฟล์ที่แก้
- ตรวจ Commit SHA และยืนยัน Branch HEAD ตรงกับ Commit สุดท้าย
- ตรวจ Diff และรายการไฟล์เปลี่ยน
- อัปเดต .ai/AI_CONTINUITY.md, .ai/AI_WORKLOG.md, .ai/NEXT_TASKS.md เมื่อถึง Milestone
- เพิ่ม Link เชื่อมระหว่าง Status Report และ Parameter Report
- ไม่เขียนทับการเปลี่ยนแปลงของผู้ใช้อย่างเงียบ ๆ
- ห้าม Force Push / Rewrite History / ลบไฟล์โดยไม่มีคำสั่ง

## 11. ระดับหลักฐานและการทดสอบ

แยกระดับให้ชัด ห้ามเลื่อนระดับเอง:
- Client Static: strings/disassembly/resource parser
- Server Source: source code + exact callsite
- Source Acceptance: test script assertions ที่รันจริง
- Node/Local Test: คำสั่งที่รันจาก runtime จริง
- GitHub Actions: workflow run ที่ตรวจผลจริง
- Build: solution/project/configuration ที่คอมไพล์จริง
- Database Runtime: Query/Schema/Stored Procedure บน DB จริง
- Server Runtime: Server process/log ที่ทำงานจริง
- Live Client: Client R188607 เปิดระบบและแสดงผลจริง

ห้ามกล่าวว่า Build ผ่าน หากไม่ได้ Build; ห้ามกล่าวว่า Client ใช้งานได้ หากไม่ได้ Live Test; ห้ามอ้าง DB row/value จาก SQL dump ที่เป็นเพียง LFS pointer; ห้ามเรียก Static Assertion ว่าเป็น Integration Test

## 12. Milestone Report

เมื่อจบ Batch/Milestone ให้รายงาน:
- อาการ/Failure Boundary ที่ตรวจ
- Root Cause ที่พิสูจน์ได้ และข้อจำกัด
- สิ่งที่ตรวจและสมมติฐานที่ตัดออก
- สิ่งที่แก้จริงและเหตุผล
- ไฟล์ที่เปลี่ยน + Blob SHA
- Client/Server/Resource/DB evidence
- Test/Build/Runtime ผลจริงและระดับหลักฐาน
- Commit SHA และ Branch HEAD
- สิ่งที่ยังไม่เสร็จ
- ขั้นตอนถัดไปที่เชื่อมกับ failure boundary ปัจจุบัน

ห้ามรายงานเปอร์เซ็นต์ความคืบหน้าที่คาดเดา

## 13. คำสั่งเริ่มต้นสำหรับแชทใหม่

เริ่มจากอ่านเอกสารและตรวจ Branch ล่าสุดตามข้อ 3 จากนั้นดำเนิน G01 ต่อจาก Milestone ล่าสุดใน GitHub โดยให้โฟกัสที่ Root Cause ของ Event Page ตามข้อ 6

หาก Gate A/B ถูกปิดด้วย Source แล้ว ให้หาหลักฐาน Runtime ที่มีอยู่ก่อน ถ้ายังไม่มีก็ทำ Source/Acceptance/Build ต่อในสิ่งที่ทำได้ และเตรียมรายการ Log ที่ต้องใช้จากการทดสอบครั้งเดียวให้ชัดเจน ไม่วนกลับไปทำ RE ทั่วไป

**คำสั่งสำคัญที่สุด: ทำงานต่อเนื่องเป็นรอบใหญ่ ลงมือแก้ไขและตรวจสอบจริงบน GitHub ยึดสาเหตุที่ทำให้ Event Page ไม่เปิดเป็นหลัก อย่าหยุดรายงานเรื่องเล็ก ๆ อย่าทำ RE กว้างโดยไม่เกี่ยวกับจุดเสีย และอย่าให้ผู้ใช้ต้องคอยกระตุ้นให้ดำเนินการต่อทุกครั้ง**


## Client-version-specific opcode pre-patch architecture (2026-12-28)

- Every Client version must have independent Agent outer RX, Agent outer TX, Room inner RX and Room inner TX map files under protocol-maps/<ClientProfileId>/. Agent also has separate broad and approved RX/TX assets. Never derive TX from RX at runtime and never borrow entries from a different Client profile.
- Agent runtime selects the folder only by explicit ClientProfileId through ClientOpcodeMappingCatalog. Room runtime selects the same ClientId folder through RoomOpcodeTranslator. Missing, malformed or duplicate-source maps must fail closed. The no-profile resolver overloads must never silently default to R187237.
- Add future pre-patch profiles by preserving versioned Client evidence, adding the profile's Agent opcode table and Room translator source paths to tools/gen_client_opcode_maps.js, then generating the six files. Wildcard project Content items package map files without adding per-profile csproj entries.
- Verify broad and approved RX/TX independently. Do not assume the directions have equal counts, do not reverse a direction to make a table, and do not treat map presence as handler/body/ACK support.
- R188607 test mode continues forcing RX/TX/Broad on. Keep G01 Lobby Event as the active feature queue; this mapping isolation work is a minimal protocol infrastructure dependency, not permission to start other feature groups.
