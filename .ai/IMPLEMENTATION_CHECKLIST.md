# R188607 Server Implementation Checklist

Branch: `work/r187237-room-inner-opcode-compat`
เป้าหมาย: ทำให้ Server รองรับ Client R188607 และตรวจสอบการทำงานจริง ไม่ใช่รายการวิจัยเชิงลึก

## มีอยู่แล้ว / ใช้งานได้บางส่วน

1. **Lobby Core**
   - มี Login และเส้นทางเข้า Lobby พื้นฐานที่ใช้งานได้
   - มี Lobby Quest / Quest Event handler เดิม แต่ยังไม่ถือว่าเป็น EventChannelRenewal

2. **Room / Gameplay**
   - มีระบบ Room และ Gameplay เดิมใน Server
   - ความครบถ้วนของแต่ละ Game Mode และ Result/Reward ยังต้องตรวจสอบแยก

3. **Mission**
   - มี Mission Handler และการบันทึก Condition ผ่าน `usp_mission_ConditionUpdateAchievedPoints`
   - Type155 ยังไม่ authoritative และยังไม่ถือว่าสมบูรณ์

4. **Character / Inventory**
   - มีระบบโหลด Avatar Item และ Item Handler เดิม
   - Type3/Type4 และการคำนวณ Ownership บางส่วนยังมีช่องว่าง

## ยังไม่แก้ / ต้องพัฒนาเพิ่ม

1. **Lobby Core + Lobby Event**
   - EventChannelRenewal ยังไม่เสร็จและยังเปิดหน้ายืนยันผลกับ Client ไม่ได้
   - ตรวจพบว่า Request เริ่มต้น 2 เส้นทางมีของรองรับอยู่แล้ว: `GET_AVATAR_ITEM_ONE` (raw 542) และ `NEW_SEASON_PASS_USER_INFO` (raw 1199) พร้อม Handler/ACK mapping ใน Server; ยังไม่ได้ยืนยันด้วยการทดสอบ Client รอบ Event UI
   - EventChannelRenewal 7 คู่มี logical opcode 3000–3013 และ R188607 raw mapping ใน broad test set แล้ว; เพิ่ม raw-wire capture handler ที่ ClientConnection route ไปยัง `EventChannelRenewalR188607Handle` เพื่อบันทึก request ทั้ง 7 และ expected ACK คู่กันแล้ว (capture-only: ยังไม่ส่ง ACK และยังไม่ทำ DB/state mutation)
   - Request raw: 726, 799, 1070, 1227, 1579, 1797, 1811; paired ACK raw: 2036, 1007, 450, 1237, 927, 748, 1277
   - Request/ACK payload contracts และ Client-acceptable ACK serializers ยังไม่ยืนยันครบ; ต้องใช้ Client test/capture ปิดรายละเอียดก่อนเพิ่ม response body
   - Event UI control-to-open path และข้อมูลที่ต้องใช้แสดงหน้าหลักยังต้องปิดงาน
   - Auction System ต้องแยกจาก TR Auction และ Nickname Auction ก่อนทำ Handler

2. **Account / Player Data Foundation**
   - ยังไม่มีการตรวจสอบและจัดระเบียบ shared player/session state ให้ทุกระบบใช้ร่วมกันอย่างครบถ้วน

3. **Inventory + Item Lifecycle**
   - ยังต้องปิดช่องว่าง Add/Remove/Move/Expire และ transaction safety รวมถึงการส่งรางวัล

4. **Currency + Economy Transaction**
   - ยังต้องตรวจสอบและทำธุรกรรมเงินให้ปลอดภัยและเชื่อมกับ Inventory

5. **Event / Reward Framework**
   - ยังต้องทำ Event schedule/state/participation/claim และป้องกันรับรางวัลซ้ำ

6. **Character / Avatar / Stat Foundation**
   - ยังต้องตรวจสอบความครบถ้วนของ Character, Costume, Stat และ synchronization รวมถึง MyRoom

7. **Social / Community Foundation**
   - ยังต้องตรวจสอบและเติม Friend/Guild protocol, membership และ state synchronization

8. **Room / Gameplay Foundation**
   - ยังต้องตรวจสอบ lifecycle, synchronization, Game Mode, Result และ Reward ให้ครบกับ R188607

## กติกาการติ๊กสถานะ

- ย้ายหัวข้อจาก “ยังไม่แก้” ไป “แก้แล้ว” เมื่อมีการ Implement จริงและมีหลักฐานทดสอบรองรับ
- แยกสถานะ Build ผ่าน, Packet ถูกต้อง และ Client ใช้งานได้จริง ห้ามนับแทนกัน
- ไม่เดา Packet field, Opcode route หรือ DB schema; ถ้าหลักฐานไม่พอให้คงเป็นงานค้าง
- ใช้ Client R188607 เป็นข้อกำหนดหลัก; ข้อมูลปี 2021 ใช้เทียบเคียงเท่านั้น
- อัปเดตไฟล์นี้เฉพาะเมื่อสถานะระบบเปลี่ยน ไม่บันทึกรายละเอียดวิจัยยาว ๆ
