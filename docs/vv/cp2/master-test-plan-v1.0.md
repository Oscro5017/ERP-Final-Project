# CP2 Master Test Plan v1.0

ทีม T13 · ENGSE601 Verification & Validation · ระบบ ERP บ้านผักสดฟาร์ม  
วันจัดทำ: 25 ธ.ค. 2569 · กำหนดส่ง CP2: 27 ธ.ค. 2569 เวลา 23:59 น.

## 1. วัตถุประสงค์และแนวทาง

แผนนี้กำหนดขอบเขต ลำดับ วิธีทดสอบ เกณฑ์เริ่ม/จบ ผู้รับผิดชอบ และ effort สำหรับการทดสอบระบบ ERP บ้านผักสดฟาร์มตั้งแต่ CP2 จนจบภาคเรียน ทีมจะเริ่มจากความเสี่ยงที่กระทบความถูกต้องของข้อมูลและความลับของฟาร์ม แล้วขยายไปยังการทำงานครบวงจร ประสิทธิภาพ ความน่าเชื่อถือ และ UAT

โครงสร้างเอกสารจัดตามหัวข้อแผนทดสอบหลักที่ใช้ใน ISO/IEC/IEEE 29119-3: วัตถุประสงค์/ขอบเขต, test strategy, เกณฑ์เริ่มและจบ, test environment/data, งานและกำหนดการ, บทบาท, ความเสี่ยง และการรายงานผล ทั้งนี้แผนนี้เป็นเอกสารวางแผนของทีม ไม่ใช่การรับรอง compliance ของมาตรฐาน

## 2. เอกสารอ้างอิงและ baseline

| แหล่ง | ใช้สำหรับ |
|---|---|
| `docs/vv/00-vv-profile.md` | บริบททีมและ 3 ความเสี่ยงหลัก: สต็อก/การเงิน, encryption/masking, migration |
| `docs/vv/02-vv-strategy.md` | ระดับทดสอบ เครื่องมือ ผู้รับผิดชอบ; coverage ≥70% line ทั้งระบบ และ ≥80% branch สำหรับส่วน integrity level 3 |
| `docs/srs/SRS-T13.docx/.pdf` ฉบับ 1.2, tag `srs-v1.2` ตาม handoff | requirement และเกณฑ์ระบบปัจจุบัน; RTM อยู่หัวข้อ 7 |
| `docs/design/openapi.yaml`, `docs/MASKING_POLICY.md` | API และกติกาปิดบังข้อมูล |
| GitHub issues #48–#83 ตาม handoff | ช่องว่างระหว่างโค้ดกับ SRS 1.2 และสถานะที่ต้องติดตาม |

ผลทดสอบทุกครั้งต้องบันทึก commit/tag, เวอร์ชัน SRS, environment, วันที่, ผู้ทดสอบ, test case ที่รัน, ผลจริง, defect link และหลักฐานที่ตรวจซ้ำได้ ห้ามนำตัวเลขจาก test run คนละ commit มาอ้างรวมกัน

## 3. ขอบเขต

### 3.1 อยู่ในขอบเขต

- Backend API, SQLite และ web/mobile ที่อยู่ใน baseline การทดสอบ
- กฎธุรกิจและ end-to-end workflows สำหรับการปลูก กิจกรรม คลัง เอกสารซื้อขาย และการเงินตาม requirement ที่ตกลงแล้ว
- Authentication, authorization, encryption และ masking ตามบทบาท owner/developer
- Database migration, backup/restore และ recovery
- NFR ที่ระบุใน SRS เช่น performance, resource use, coverage, reliability, data correctness และ usability/UAT
- ฟีเจอร์ SRS 1.2 เช่น offline/sync, production cycle/planting sets และ power-loss resilience เมื่อ implementation เข้าสู่ baseline ทดสอบแล้ว

### 3.2 นอกขอบเขตหรือรอการตัดสิน

- ความแม่นยำของพยากรณ์อากาศจากผู้ให้บริการภายนอก; ทดสอบเฉพาะการรับ/จัดเก็บ/แสดงและกรณี service ใช้งานไม่ได้
- iOS และ sensor/IoT ตามขอบเขตที่ handoff ระบุ
- ข้อกำหนด TBD-02, TBD-11, TBD-12, TBD-13 และ TBD-14 จนมีข้อสรุปและ baseline ใหม่
- ฟีเจอร์ที่ยังไม่มี implementation จะเตรียม test design ได้ แต่ยังรายงาน pass ไม่ได้

## 4. ลำดับและกลยุทธ์การทดสอบ

จัดลำดับตาม risk register (`risk-register.md`) โดยเริ่มจาก R-01 ถึง R-03 ซึ่งเป็นสามความเสี่ยงใน V&V Profile แล้วตามด้วยความเสี่ยง SRS 1.2 ที่ยังไม่มี implementation

| ลำดับ | ระดับ/ชนิด | งานทดสอบและจุดเน้น | เครื่องมือ/หลักฐาน | ผู้รับผิดชอบ |
|---:|---|---|---|---|
| 1 | Inspection / unit / integration | สต็อก เอกสารซื้อขาย และการเงิน: ค่าขอบหน่วย/ทศนิยม, ยอดก่อน-หลัง, ยกเลิก, partial delivery, การไม่สร้างผลข้างเคียงซ้ำ, reconcile ยอด | pytest, FastAPI TestClient, DB assertions, test report และ issue | ณัฐพงศ์ |
| 2 | Inspection / unit / integration / security | Encryption/masking: matrix endpoint × field × role, owner/developer, developer edit, wrong key, no plaintext in response/log/DB | pytest, ตรวจ response/log/test DB ด้วยข้อมูลสมมติ, coverage report | ณัฐพงศ์; ณัฐวิโรจน์ตรวจหลักฐาน |
| 3 | Integration / recovery | Migration กับฐานข้อมูลสำเนาจากรุ่นก่อน, foreign-key/integrity check, backup/restore, rollback; ทดลองบน Pi 4 เมื่ออนุมัติและมีสำเนา | pytest, SQLite integrity checks, backup scripts, deploy/recovery record | ณัฐพงศ์; ณัฐวิโรจน์บน Pi |
| 4 | Unit / integration / regression | Requirement สำคัญที่ตกลงแล้วใน F-01–F-08 และ regression ของ backend, web, mobile | pytest, Vitest, flutter_test, CI report | ณัฐพงศ์ |
| 5 | System / performance / reliability | UC ที่อยู่ใน baseline, NFR performance/resource, backup/recovery และอุปกรณ์ที่ระบุใน SRS; ทดสอบบน Pi 4 จริงเมื่อพร้อม | pytest end-to-end, k6, psutil, runbook/checklist | ณัฐพงศ์, ณัฐวิโรจน์ |
| 6 | System / offline-sync | Snapshot, local queue, retry/idempotency, conflict, stale snapshot, network recovery และ power loss เมื่อ implementation พร้อม | Flutter/backend integration, hotspot test, event/log evidence | ณัฐพงศ์, ณัฐวิโรจน์ |
| 7 | Acceptance (UAT) | เจ้าของฟาร์มทำงานหลัก 5 อย่างบน Android โดยไม่ต้องช่วย และตรวจ workflow ที่ตกลงกันบน deployment เป้าหมาย | แบบบันทึก UAT, observation, issue/acceptance record | ณัฐวิโรจน์ประสาน; เจ้าของฟาร์มเป็นผู้ทดสอบ; ณัฐพงศ์แก้ defect |

การทดสอบอัตโนมัติเป็นหลักสำหรับ unit/integration/regression; inspection ใช้กับ requirement, design, masking policy และ migration plan; manual/system ใช้กับ mobile, Pi, recovery และ UAT

## 5. เกณฑ์เริ่มทดสอบ (Entry Criteria)

เริ่ม test cycle ได้เมื่อครบทุกข้อที่เกี่ยวข้อง:

1. ระบุ commit/tag และ SRS version ที่จะทดสอบแล้ว และ requirement ในรอบนั้นมี acceptance criteria ที่ไม่กำกวม
2. PR ที่รวม code สำหรับรอบนั้นผ่าน lint/CI และ reviewer ตามกติกาทีม; ส่วน encryption, masking และ migration ต้องมี reviewer 2 คนตาม V&V Strategy
3. Test environment ติดตั้งได้และมี configuration ที่ปลอดภัย; ใช้ข้อมูลจำลองเท่านั้น ไม่ใช้ข้อมูลลูกค้าหรือข้อมูลฟาร์มจริง
4. Test data และฐานข้อมูลเริ่มต้นมี snapshot/backup ที่กู้คืนได้; ก่อน migration/recovery มีสำเนาแยกและบันทึก hash/รุ่น schema
5. Dependencies ที่จำเป็นพร้อม; external service ที่ไม่พร้อมต้องจำลองหรือระบุเป็นข้อจำกัด ไม่ถือผลนั้นว่าผ่าน
6. Test case ระบุ requirement, precondition, steps, expected result, severity ของกรณีผิด และหลักฐานที่ต้องเก็บ
7. สำหรับ Pi test: ได้รับอนุญาตให้แตะเครื่องเป้าหมาย, มีผู้รับผิดชอบอยู่ด้วย, และมีแผน rollback; ห้ามเปลี่ยน Pi 5 ของอาจารย์โดยไม่มีอนุญาต

ถ้า requirement ยังไม่มีข้อสรุป ให้ระบุ `Blocked/Pending decision` และไม่เริ่มตัดสิน pass/fail ของ requirement นั้น

## 6. เกณฑ์จบ (Exit Criteria)

Test cycle หรือ release candidate จะจบได้เมื่อ:

1. รัน test case ที่วางแผนไว้ครบ 100% หรือทุกกรณีที่ยังไม่รันมีสถานะ blocked/deferred พร้อมเหตุผล ผู้อนุมัติ และวันทบทวน
2. Test case ที่ครอบคลุม requirement ความสำคัญ M ในขอบเขตรอบนั้นผ่าน 100%; requirement ที่ไม่ผ่านต้องมี defect และห้ามเรียก release candidate ว่าผ่าน
3. ไม่มี defect ระดับ critical เปิดค้าง; defect major ที่ยังเปิดต้องมี workaround/ผลกระทบ ผู้รับผิดชอบ กำหนดแก้ และการยอมรับจากทีมก่อน exit
4. Coverage ถึงเกณฑ์จาก V&V Strategy: line coverage ≥70% ทั้งระบบ และ branch coverage ≥80% สำหรับส่วน integrity level 3 (encryption/masking และ migration); รายงานต้องมาจาก commit เดียวกับที่อ้างผล
5. R-01: reconciliation ของ stock/finance ผ่านทุกกรณีสำคัญ; R-02: masking matrix ครบและไม่มีข้อมูลลับรั่ว; R-03: migration, integrity check, backup/restore และ rollback ผ่านบนสำเนาที่ระบุรุ่น
6. Regression suite ผ่าน หรือ failure ที่ไม่เกี่ยวข้องถูกยืนยันว่าเป็น known issue พร้อม defect ID; ไม่มี failure ที่ยังไม่ได้ triage
7. System/UAT evidence, environment, build/commit, requirement mapping, test result และ defect status ถูกเก็บไว้ในเอกสาร/issue ที่ทีมเปิดตรวจได้
8. สำหรับ UAT: เจ้าของฟาร์มทำงานหลัก 5 อย่างตาม NFR-09 ได้ด้วยตนเอง; ผลไม่ผ่านต้องมี defect/ข้อเสนอแก้และนัด retest

การผ่านเกณฑ์เฉพาะรอบไม่เท่ากับอนุมัติใช้งานจริง หาก requirement SRS 1.2 ที่สำคัญยังไม่มี implementation หรือยังไม่มีข้อยุติ ให้ระบุข้อจำกัดชัดเจน

## 7. สภาพแวดล้อมและข้อมูลทดสอบ

- Developer environment: backend FastAPI + SQLite, React/Vite, Flutter Android; ใช้เวอร์ชัน dependency ที่ commit ระบุ
- CI: lint และ automated tests บน PR; เก็บผลตาม commit
- Pi system test: เป้าหมาย Pi 4 3GB ที่ฟาร์มตาม V&V Strategy; เริ่มบนสำเนาข้อมูล/backup ก่อน; Pi 5 เป็นของอาจารย์และต้องได้รับอนุญาตก่อนแตะ
- ใช้ข้อมูลสมมติที่ระบุว่าเป็นข้อมูลทดสอบ ครอบคลุมยอดปกติ ค่าขอบ การยกเลิก และข้อมูลที่ถูก mask; ห้ามใช้ secret/key จริงใน test fixture หรือ log
- Migration test ใช้ DB fixture จาก schema รุ่นที่ต้องรองรับ; บันทึก row counts, integrity check และผลเทียบข้อมูลก่อน/หลัง
- Offline/hotspot test ต้องระบุ Android device/OS, network scenario, snapshot age, queue size และเวลาเริ่ม/จบเพื่อวัด NFR ที่เกี่ยวข้อง

## 8. การติดตามผลและการรายงาน

ทุก test run บันทึก: run ID, วันที่/ผู้ทดสอบ, commit, SRS version, environment, requirement/test case IDs, จำนวนผ่าน/ไม่ผ่าน/blocked, coverage, defect IDs, แนบ log/screenshot/report ที่ไม่เปิดเผยข้อมูลลับ และข้อสรุปพร้อมข้อจำกัด

Defect ต้องระบุขั้นตอนทำซ้ำ, expected/actual, evidence, severity, requirement ที่เกี่ยวข้อง, owner และสถานะ retest. หาก SRS ไม่ชัด ให้บันทึกประเด็นข้อกำหนดที่ยังไม่มีข้อยุติหรือเปิด change issue แทนการตัดสิน acceptance criteria เอง

## 9. กำหนดการหลัก

ช่วงเวลาเป็นแผนตาม V&V Strategy และ handoff; ปรับตามผลการสรุปประเด็นค้าง, implementation และตารางวิชา โดยไม่ถือเป็นวันนัดที่อาจารย์ยืนยันแล้ว

| ช่วง | งานหลัก | ผลส่งมอบ/จุดตรวจ |
|---|---|---|
| CP2, ภายใน 27 ธ.ค. 2569 | อนุมัติ baseline ของ master plan, risk register, entry/exit criteria และ estimate | เอกสาร CP2 v1.0; บันทึกสิ่งที่ยังต้องตัดสิน |
| ปลาย ธ.ค. 2569–ม.ค. 2570 | สรุป/ติดตามประเด็นค้าง; ทำ test design สำหรับ R-01 ถึง R-03; สร้าง/ทบทวน test data | Risk-based test cases และ traceability กับ SRS 1.2 |
| ม.ค.–ก.พ. 2570 | Component, integration, regression และ system testing; รวม offline/sync และ resilience เมื่อ implementation พร้อม | Test run reports, coverage, defect/retest record, Pi test evidence |
| ปลาย ก.พ. 2570 ตาม V&V Strategy | UAT กับเจ้าของฟาร์มและตรวจ deployment workflow | UAT record และ defect disposition |
| ก่อนส่งงานปลายภาค | Regression รอบสุดท้ายและสรุปผลเทียบ exit criteria | Test summary, known limitations, release recommendation |

## 10. การประมาณการ effort

ใช้ **three-point estimating (PERT)**: `E = (O + 4M + P) / 6` โดย O = optimistic, M = most likely, P = pessimistic; หน่วยเป็น person-hours. ค่าเป็นประมาณการจากจำนวนความเสี่ยง/ระดับทดสอบใน V&V Profile และ Strategy, งานติดตาม issues ของ SRS 1.2, และขนาด baseline เดิมที่มี backend 469 tests, web 64 tests, Flutter 41 tests ตาม handoff (ผลเดิมใช้เป็นขนาดตั้งต้นเท่านั้น ไม่ใช่ผลรับรองของ commit ปัจจุบัน) งาน migration/offline/Pi มีความไม่แน่นอนสูงจึงให้ P สูงกว่า M

| กิจกรรม | O | M | P | PERT E (ชม.) | ที่มาของการประมาณ |
|---|---:|---:|---:|---:|---|
| ปรับ baseline, requirement mapping และ test case list | 2 | 4 | 6 | 4.0 | SRS 1.2, RTM และ 36 issues ที่ต้องจัดเข้าขอบเขต/สถานะ |
| ทดสอบ stock, trade documents และ finance (R-01) | 5 | 8 | 13 | 8.3 | หลายผลข้างเคียงต่อเอกสาร, rounding, cancel และ reconciliation |
| ทดสอบ encryption/masking (R-02) | 5 | 9 | 15 | 9.3 | ต้องครอบคลุม role × endpoint/field, wrong key และ coverage branch 80% |
| ทดสอบ migration/backup/restore (R-03) | 4 | 7 | 12 | 7.3 | เตรียม fixture รุ่นเก่า, เทียบข้อมูล, integrity check และ rollback |
| Regression และ test design สำหรับ requirement ที่พร้อม | 6 | 10 | 16 | 10.3 | มี 3 test suites เดิม; ต้องเพิ่ม/ปรับตาม SRS 1.2 และ defect list |
| System/Pi, offline-sync และ resilience เมื่อพร้อม | 5 | 9 | 16 | 9.5 | ต้องมี environment, hotspot/power scenarios และผล NFR; implementation ยังเป็น dependency |
| เตรียมและดำเนิน UAT, แก้/ยืนยัน defect | 3 | 6 | 10 | 6.2 | ประสานเจ้าของ, 5 งานหลัก, บันทึกผลและ retest |
| สรุปผล, coverage, defect disposition และ final report | 2 | 4 | 7 | 4.2 | รวม evidence และตรวจ exit criteria |
| **รวมโดยประมาณ** |  |  |  | **59.1** | ปัดใช้ 59 person-hours; ไม่รวมเวลารอผู้มีส่วนได้ส่วนเสียและเวลาพัฒนา feature ใหม่ |

หลักฐานประกอบ: handoff ระบุ backend 468 ผ่าน/1 ไม่ผ่าน, web 64 ผ่าน และ Flutter 41 ผ่านจาก run วันที่ 23–24 ธ.ค.; V&V Strategy ระบุ unit/integration ทุก sprint, system test ม.ค.–ก.พ. และ UAT ปลาย ก.พ. ตัวเลข effort เป็น estimate จากขอบเขตข้างต้น ไม่ได้อนุมานจากเวลารัน test suite อย่างเดียว

**ข้อสมมติและความไม่แน่นอน:** มีสมาชิก 2 คนตาม V&V Profile; effort เป็นผลรวมแรงงานทั้งทีม ไม่ใช่เวลาปฏิทิน; ไม่รวมการ implement งานใหญ่ที่ยังไม่เสร็จ เช่น offline/sync และโมเดลชุดปลูก; หากข้อกำหนดที่ยังไม่มีข้อยุติเปลี่ยน scope, test data ใช้ไม่ได้, หรือ Pi ต้องแก้ setup ให้ประเมินใหม่หลัง milestone แรก

