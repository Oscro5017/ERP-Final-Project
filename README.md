# ระบบบริหารจัดการทรัพยากรอัจฉริยะสำหรับบ้านผักสดฟาร์ม (Baan Phak Sod Farm ERP)

ระบบ ERP สำหรับฟาร์มผักไฮโดรโปนิกส์ ให้เจ้าของฟาร์มจัดการรอบการผลิต กิจกรรมฟาร์ม คลังสินค้า การขาย และรายรับรายจ่ายได้จากแอปมือถือและเว็บ พร้อมคำแนะนำอัตโนมัติจากสภาพอากาศ

## 1. ภาพรวมโครงงาน

- รหัสทีม ENGSE601: T13
- ระบบทำอะไร: จัดการรอบการผลิตบนโต๊ะปลูก 5 สถานะและการเก็บเกี่ยว บันทึกกิจกรรมและการใช้ปุ๋ย/ยาพร้อมงานแจ้งเตือน จัดการสินค้า คลัง รับเข้า และซัพพลายเออร์ จัดการลูกค้า คำสั่งซื้อ และการขาย บันทึกรายรับรายจ่ายและต้นทุนต่อรอบ แสดง Dashboard และรายงาน แสดงสภาพอากาศพร้อมคำแนะนำตามกฎ (F-01 ถึง F-08 ใน SRS) ข้อมูลอ่อนไหว เช่น ข้อมูลลูกค้า จำนวนเงิน และชื่อปุ๋ย/ยา เข้ารหัสก่อนบันทึก
- ผู้ใช้หลัก: เจ้าของฟาร์ม (บทบาท owner เห็นข้อมูลจริงทั้งหมด ใช้แอป Android เป็นหลัก) และผู้ดูแลระบบจากทีมพัฒนา (บทบาท developer เห็นข้อมูลอ่อนไหวแบบปิดไว้)
- หน่วยงานหรือผู้ใช้จริงที่ร่วมโครงงาน: บ้านผักสดฟาร์ม ให้ข้อมูลความต้องการจากการสัมภาษณ์เจ้าของฟาร์ม และร่วมทำ UAT
- สถานะตอนนี้: SRS ฉบับ 1.0 เสร็จแล้ว มีโค้ดของทุกโมดูลหลัก (ดูรายการใน [V&V Profile](docs/vv/00-vv-profile.md) ข้อ 4) กำลังตรวจโค้ดเทียบกับ SRS
- ระบบที่ deploy แล้ว: ทดลองติดตั้งบน Raspberry Pi แล้ว ยังไม่เปิดใช้งานจริงที่ฟาร์ม

### ภาพหน้าจอ

ข้อมูลในภาพเป็นข้อมูลจำลอง ไม่ใช่ข้อมูลจริงของฟาร์ม

| ภาพรวมฟาร์ม | โต๊ะปลูก |
|---|---|
| ![ภาพรวมฟาร์ม แสดงสภาพอากาศ รอบปลูกตามระยะ งานที่ถึงกำหนด และกำไรเดือนนี้](docs/screenshots/dashboard.png) | ![โต๊ะปลูก 49 โต๊ะ แสดงจำนวนตามสถานะและการ์ดรายโต๊ะ](docs/screenshots/planting-tables.png) |

งานออกแบบหน้าจอเว็บอยู่ใน Figma: [ERP บ้านผักสดฟาร์ม – Web screens](https://www.figma.com/design/g7jCoOpAvXb0qdXH8WgF3i/ERP-%E0%B8%9A%E0%B9%89%E0%B8%B2%E0%B8%99%E0%B8%9C%E0%B8%B1%E0%B8%81%E0%B8%AA%E0%B8%94%E0%B8%9F%E0%B8%B2%E0%B8%A3%E0%B9%8C%E0%B8%A1-%E2%80%93-Web-screens?node-id=0-1) มีหน้าจอหลัก 00-21 และ flow ย่อย p01-p30 ทั้งธีมสว่างและมืด

## 2. ทีมและหน้าที่

| สมาชิก | GitHub | บทบาทในโครงงาน | ฟีเจอร์หรือโมดูลที่รับผิดชอบ | งาน V&V ที่รับผิดชอบ |
|---|---|---|---|---|
| ณัฐพงศ์ จินะปัญญา | `Oscro5017` | ออกแบบและพัฒนา frontend · backend · ฐานข้อมูล | ทุกโมดูลของเว็บ แอปมือถือ และ API | unit test · integration test · system test · ดูแลชุดทดสอบ regression |
| ณัฐวิโรจน์ สุทธิธารมงคล | `Nutthavirot` | ติดตั้งฮาร์ดแวร์และ deploy · เอกสารโครงงาน | การติดตั้งบน Raspberry Pi · เอกสาร SRS และ V&V | system test บนเครื่องในฟาร์ม · ประสาน UAT · ผู้บันทึกในการทบทวน |

- อาจารย์ที่ปรึกษาโครงงาน: อาจารย์อรษา สิระษากมล

## 3. เทคโนโลยีและการรันระบบ

- ภาษา เฟรมเวิร์ก และฐานข้อมูล: Python กับ FastAPI และ SQLAlchemy · SQLite · เว็บ React 19 กับ Vite, Tailwind และ Chart.js · แอปมือถือ Flutter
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

รัน linter ในเครื่องก่อนเปิด pull request

```bash
.venv/bin/pip install -r backend/requirements-dev.txt
.venv/bin/ruff check backend                      # backend
cd web && npm run lint                            # เว็บ
```

รายละเอียดโครงสร้าง repo ข้อมูลตัวอย่าง การตั้งค่า push และการติดตั้งบน Raspberry Pi อยู่ที่ [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)

## 4. เอกสารของโครงงาน

| เอกสาร | ไฟล์ใน repo | ฉบับหรือสถานะ |
|---|---|---|
| แบบเสนอโครงงาน | [docs/srs/proposal.pdf](docs/srs/proposal.pdf) | ส่งแล้ว 29 พ.ย. 2569 |
| SRS และ RTM | [docs/srs/SRS-T13.pdf](docs/srs/SRS-T13.pdf) · [.docx](docs/srs/SRS-T13.docx) (RTM อยู่ในหัวข้อ 7) | 1.0 · 6 ธ.ค. 2569 · tag `srs-v1.0` |
| เอกสารออกแบบ | `docs/design/` · API spec [docs/design/openapi.yaml](docs/design/openapi.yaml) | ยังไม่มี SDD ส่ง 15 ธ.ค. 2569 |
| นโยบายการเข้ารหัสและปิดบังข้อมูล | [docs/MASKING_POLICY.md](docs/MASKING_POLICY.md) | ใช้งานอยู่ |
| V&V Profile | [docs/vv/00-vv-profile.md](docs/vv/00-vv-profile.md) | แม่แบบ 1.2 · 6 ธ.ค. 2569 |
| ใบงานครั้งที่ 1 | [docs/vv/01-case-analysis.pdf](docs/vv/01-case-analysis.pdf) | ส่งแล้ว 29 พ.ย. 2569 |
| V&V Strategy | [docs/vv/02-vv-strategy.md](docs/vv/02-vv-strategy.md) | 1.0 · 6 ธ.ค. 2569 |
| จุดตรวจ CP1–CP5 | `docs/vv/cp1/` … `docs/vv/cp5/` | ยังไม่ถึงกำหนด |

## 5. การทำงานร่วมกันและการแจ้งข้อบกพร่อง

- branch หลัก: `main` ไม่ push ตรง ทุกการแก้ไขรวมทั้งเอกสารเข้าผ่าน pull request
- วิธีรวมโค้ด: ทำงานใน branch แยก เช่น `feature/activities` แล้วเปิด pull request เข้า `main` ให้สมาชิกอีกคนรีวิวและกด Approve อย่างน้อย 1 คนก่อน merge คนเปิด pull request อนุมัติของตัวเองไม่ได้ และใช้กติกานี้ทุก Sprint (ส่วนเข้ารหัส ปิดบังข้อมูล และ migration รีวิว 2 คน ตาม [V&V Strategy](docs/vv/02-vv-strategy.md))
- CI ที่รันทุก pull request: linter ตาม [.github/workflows/lint.yml](.github/workflows/lint.yml) คือ Ruff สำหรับ backend ([backend/ruff.toml](backend/ruff.toml)) และ ESLint สำหรับเว็บ ([web/eslint.config.js](web/eslint.config.js)) ต้องผ่านก่อน merge ส่วน pytest และ Vitest ยังรันในเครื่องให้ผ่านทั้งหมดก่อน merge
- แจ้งข้อบกพร่อง: เปิด issue ติดป้าย `type:defect` กับป้ายความรุนแรงหนึ่งป้าย `severity:critical`, `severity:major` หรือ `severity:minor`
- รุ่นของเอกสาร: ใช้ git tag เช่น `srs-v1.0`, `srs-v1.1`
