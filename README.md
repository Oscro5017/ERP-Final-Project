# ERP บ้านผักสดฟาร์ม (Organic Farm ERP)

ระบบบริหารจัดการทรัพยากร (ERP) สำหรับฟาร์มผักไฮโดรโปนิกส์ ให้เจ้าของฟาร์มจัดการการปลูก กิจกรรมฟาร์ม สต็อก การซื้อขาย และรายรับรายจ่ายได้จากมือถือและเว็บ

## 1. ภาพรวมโครงงาน

- รหัสทีม ENGSE601: T13
- ระบบทำอะไร: วางแผนและติดตามรอบการปลูกบนโต๊ะปลูก บันทึกกิจกรรมฟาร์มและการใช้ปุ๋ย/ยาซึ่งตัดสต็อกและบันทึกต้นทุนให้อัตโนมัติ จัดการสินค้าและสต็อก (รวมผักสด) เอกสารซื้อขาย ใบสั่งขาย ลูกค้า ผู้จำหน่าย และรายรับรายจ่าย แจ้งเตือนงานที่ต้องทำทุกเช้า แสดงสภาพอากาศและข้อมูลเซนเซอร์ และสรุปผลใน dashboard ข้อมูลอ่อนไหว เช่น ข้อมูลลูกค้า จำนวนเงิน และสูตรปุ๋ย เข้ารหัสก่อนบันทึก
- ผู้ใช้หลัก: เจ้าของฟาร์ม (บทบาท owner เห็นข้อมูลทั้งหมด) และผู้พัฒนา (บทบาท developer ดูแลระบบ เห็นข้อมูลอ่อนไหวแบบปิดบัง)
- หน่วยงานหรือผู้ใช้จริงที่ร่วมโครงงาน: บ้านผักสดฟาร์ม ให้ข้อมูลความต้องการจากการสัมภาษณ์เจ้าของฟาร์ม และร่วมทำ UAT
- สถานะตอนนี้: มีโค้ดของทุกโมดูลหลักแล้ว (ดูรายการใน [V&V Profile](docs/vv/00-vv-profile.md) ข้อ 4) กำลังปรับ SRS ฉบับ 1.0 และตรวจโค้ดเทียบกับ SRS
- ระบบที่ deploy แล้ว: ทดลองติดตั้งบน Raspberry Pi แล้ว ยังไม่เปิดใช้งานจริงที่ฟาร์ม

## 2. ทีมและหน้าที่

| สมาชิก | GitHub | บทบาทในโครงงาน | ฟีเจอร์หรือโมดูลที่รับผิดชอบ | งาน V&V ที่รับผิดชอบ |
|---|---|---|---|---|
| ณัฐพงศ์ จินะปัญญา | `Oscro5017` | ออกแบบและพัฒนา frontend · backend · ฐานข้อมูล | ทุกโมดูลของเว็บ แอปมือถือ และ API | unit test · integration test · system test · ดูแลชุดทดสอบ regression |
| ณัฐวิโรจน์ สุทธิธาลมงคล | `Nutthavirot` | ติดตั้งฮาร์ดแวร์และ deploy · เอกสารโครงงาน | การติดตั้งบน Raspberry Pi · เอกสาร SRS และ V&V | system test บนเครื่องในฟาร์ม · ประสาน UAT · ผู้บันทึกในการทบทวน |

- อาจารย์ที่ปรึกษาโครงงาน: -

## 3. เทคโนโลยีและการรันระบบ

- ภาษา เฟรมเวิร์ก และฐานข้อมูล: Python กับ FastAPI และ SQLAlchemy · SQLite · เว็บ React 19 กับ Vite และ Tailwind · แอปมือถือ Flutter
- บริการภายนอกที่ระบบใช้: Open-Meteo สำหรับพยากรณ์และข้อมูลสภาพอากาศย้อนหลัง · Firebase Cloud Messaging สำหรับ push ไปมือถือ Android (ไม่บังคับ)
- สิ่งที่ต้องติดตั้งก่อน: Python 3 · Node.js และ npm · Flutter SDK (เฉพาะแอปมือถือ)

ติดตั้งและรันบนเครื่องตัวเอง (Windows ใช้ `.venv\Scripts\` แทน `.venv/bin/`)

```bash
python -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
cp .env.example .env          # ใส่ ENCRYPTION_KEY ที่สร้างเอง ไฟล์ .env ไม่ commit
.venv/bin/python -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend --port 8000

cd web                        # เปิดอีก terminal
npm install
npm run dev                   # เว็บที่ http://localhost:3000 · API ที่ http://localhost:8000
```

รันชุดทดสอบ

```bash
cd backend && ../.venv/bin/python -m pytest -q    # unit และ integration test ของ backend ด้วย pytest
cd web && npm test                                # unit test ของเว็บด้วย Vitest
```

รายละเอียดโครงสร้าง repo ข้อมูลตัวอย่าง การตั้งค่า push และการติดตั้งบน Raspberry Pi อยู่ที่ [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)

## 4. เอกสารของโครงงาน

| เอกสาร | ไฟล์ใน repo | ฉบับหรือสถานะ |
|---|---|---|
| แบบเสนอโครงงาน | [docs/srs/proposal.pdf](docs/srs/proposal.pdf) | ส่งแล้ว 29 พ.ย. 2569 |
| SRS และ RTM | `docs/srs/SRS-T13.docx` · `.pdf` | กำลังปรับ ฉบับ 1.0 ส่ง 8 ธ.ค. 2569 · tag `srs-v1.0` |
| เอกสารออกแบบ | `docs/design/` · API spec [docs/api/openapi.json](docs/api/openapi.json) | ยังไม่มี SDD ส่ง 15 ธ.ค. 2569 |
| นโยบายการเข้ารหัสและปิดบังข้อมูล | [docs/MASKING_POLICY.md](docs/MASKING_POLICY.md) | ใช้งานอยู่ |
| V&V Profile | [docs/vv/00-vv-profile.md](docs/vv/00-vv-profile.md) | แม่แบบ 1.2 · 6 ธ.ค. 2569 |
| ใบงานครั้งที่ 1 | [docs/vv/01-case-analysis.pdf](docs/vv/01-case-analysis.pdf) | ส่งแล้ว 29 พ.ย. 2569 |
| V&V Strategy | [docs/vv/02-vv-strategy.md](docs/vv/02-vv-strategy.md) | 1.0 · 6 ธ.ค. 2569 |
| จุดตรวจ CP1–CP5 | `docs/vv/cp1/` … `docs/vv/cp5/` | ยังไม่ถึงกำหนด |

## 5. การทำงานร่วมกันและการแจ้งข้อบกพร่อง

- branch หลัก: `main` ไม่ push ตรง
- วิธีรวมโค้ด: ทำงานใน branch แยก เช่น `feature/activities` แล้วเปิด pull request เข้า `main` ให้สมาชิกอีกคนรีวิวก่อน merge (ส่วนเข้ารหัส ปิดบังข้อมูล และ migration รีวิว 2 คน ตาม [V&V Strategy](docs/vv/02-vv-strategy.md))
- CI ที่รันทุก pull request: ยังไม่มี ตอนนี้รัน pytest และ Vitest ในเครื่องให้ผ่านทั้งหมดก่อน merge
- แจ้งข้อบกพร่อง: เปิด issue ติดป้าย `type:defect` กับป้ายความรุนแรงหนึ่งป้าย `severity:critical`, `severity:major` หรือ `severity:minor`
- รุ่นของเอกสาร: ใช้ git tag เช่น `srs-v1.0`, `srs-v1.1`
