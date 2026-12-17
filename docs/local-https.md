# HTTPS สำหรับทดสอบมือถือใน Wi-Fi เดียวกัน

## เปิดระบบ

เปิด Terminal ในโฟลเดอร์โครงการ ใช้ Windows PowerShell 5.1 ที่มากับ Windows หรือ PowerShell 7 และ Docker Compose 2.24.4 ขึ้นไป หาก VS Code หา `pwsh` ไม่พบ ให้ใช้คำสั่งนี้

```powershell
powershell.exe -NoProfile -File .\scripts\start-local-https.ps1 -LanIp 192.168.1.188
```

เมื่อใช้ HTTPS ให้เปิดระบบด้วยสคริปต์ข้างต้นทุกครั้ง การรัน `docker compose up -d` ด้วยชุด local ปกติอาจเปลี่ยนเว็บกลับเป็น HTTP แม้ Caddy ยังทำงานอยู่ ทำให้หน้าโหลดค้างหรือ Login ได้ 403 ให้รันสคริปต์อีกครั้งเพื่อคืนค่า HTTPS โดยใช้ฐานข้อมูลเดิม

หากมีการ์ดเครือข่ายที่ออก gateway เพียงตัวเดียว ละ `-LanIp` เพื่อให้ตรวจอัตโนมัติได้ IP เปลี่ยนให้รันคำสั่งใหม่ด้วย IP ปัจจุบัน CA เก็บถาวรใน Docker volume เดิม จึงไม่ต้องติดตั้ง CA ใหม่ตราบใดที่ไม่ลบ volume นั้น

| URL / พอร์ต | ใช้ทำอะไร |
| --- | --- |
| `https://192.168.1.188:8443` | เว็บบนมือถือ ต้องติดตั้งและเชื่อถือ CA ก่อน |
| `https://localhost:8443` | เว็บบนคอมพิวเตอร์ ต้องเชื่อถือ CA บนคอมพิวเตอร์หากใช้ผ่าน browser |
| `http://192.168.1.188:8080/saraburi-local-ca.cer` | ดาวน์โหลด **ใบรับรอง CA สาธารณะ** เพื่อติดตั้งครั้งแรก |
| `127.0.0.1:3000` | Next.js ภายในเครื่อง ในโหมดนี้ไม่เปิด HTTP ของแอปออก Wi-Fi |

`docker-compose.https.yml` รวมกับไฟล์ local เดิม ใช้ฐานข้อมูล/รูปหลักฐาน/บัญชีเดิม Caddy reverse proxy รักษา Host และส่ง forwarded protocol ให้ Next.js; `APP_ORIGIN` เป็น HTTPS ของ IP และอนุญาต HTTPS localhost เพิ่มใน development cookie Login ตั้ง `Secure` ไม่มีการปิด Origin check หรือปิดการตรวจ HTTPS ของแอป

พอร์ต 8080 ให้ดาวน์โหลดเฉพาะไฟล์ CA และ healthcheck เส้นทางอื่น redirect ไป HTTPS ไม่ได้ให้ Login ผ่าน HTTP พอร์ตเปิดเฉพาะ IP ของ Wi-Fi และ localhost ที่ระบุ ไม่เปิดพอร์ตใหม่กับทุก network interface

## ติดตั้ง CA บนมือถือครั้งแรก

เชื่อมต่อ Wi-Fi เดียวกัน เปิดลิงก์ดาวน์โหลดด้านบน เปรียบเทียบ SHA-256 fingerprint ของ **ใบรับรอง** กับค่าที่สคริปต์แสดงหรือไฟล์ `.local-https/ca-fingerprint.txt` ใช้เฉพาะ CA ของเครื่องทดสอบนี้ ไม่ติดตั้งไฟล์ที่ไม่ทราบที่มา

### iOS / iPadOS

1. เปิดลิงก์ดาวน์โหลด CA ด้วย Safari และอนุญาตดาวน์โหลดโปรไฟล์
2. Settings → General → VPN & Device Management (หรือ Profile Downloaded) → เลือก **Saraburi Food Surplus Local CA** → Install และใส่รหัสเครื่อง
3. Settings → General → About → Certificate Trust Settings → เปิด **Enable Full Trust** ให้ root CA นี้
4. ปิดแท็บเดิมแล้วเปิด `https://192.168.1.188:8443` ต้องไม่มีคำเตือนใบรับรอง
5. Login ใหม่ เปิดหน้าสแกนและแตะเปิดกล้อง → Allow; แตะสาขาใกล้ฉัน → อนุญาตตำแหน่ง เปิด Precise Location หากต้องการความแม่นยำ

การติดตั้งโปรไฟล์อย่างเดียว **ยังไม่ทำให้เชื่อถือ TLS** ต้องเปิด Full Trust เพิ่มด้วย ตาม [Apple Support](https://support.apple.com/en-us/102390)

### Android / Chrome

1. ดาวน์โหลด CA ด้วย Chrome
2. Settings → Security & privacy → More security settings → Encryption & credentials → Install a certificate → **CA certificate** แล้วเลือกไฟล์ `saraburi-local-ca.cer`
3. ชื่อเมนูอาจต่างกันตามยี่ห้อ บางเครื่องต้องตั้ง PIN/Screen lock หรือจำกัดการติดตั้ง CA โดยนโยบายหน่วยงาน ดู [Google Pixel Help](https://support.google.com/pixelphone/answer/2844832)
4. ปิดแท็บเดิม เปิด `https://192.168.1.188:8443` ใหม่ ต้องไม่มีคำเตือนใบรับรอง จากนั้น Login และอนุญาต Camera/Location เมื่อกดใช้

เมื่อเข้า HTTPS และเชื่อถือสำเร็จแล้ว จึงเพิ่ม PWA จาก URL ใหม่นี้ หากมีไอคอนแอปที่ติดตั้งจาก HTTP เดิม ให้ติดตั้งใหม่จาก HTTPS ข้อมูล session ของ HTTP และ HTTPS อาจต่างกัน จึงต้อง Login ใหม่

## ไฟล์ใบรับรองและความปลอดภัย

- ส่งให้มือถือเฉพาะ `.local-https/saraburi-local-ca.cer` ซึ่งเป็น public certificate ไม่ใช่ private key
- Private keys อยู่ใน volume `lan_caddy_data` ไม่ export ไป shared folder และไม่ส่งเข้า Docker image/Git
- `.local-https/` กับ `.env.lan-https` เป็นข้อมูล local ที่ถูก ignore
- การเชื่อถือ root CA อนุญาตให้ CA นี้รับรองเว็บไซต์ได้ ใช้เฉพาะอุปกรณ์ทดสอบ และนำ CA/profile ออกเมื่อเลิกทดสอบ
- อย่ากดข้ามคำเตือนใบรับรองเพื่อทดสอบกล้อง ต้องติดตั้ง CA และตรวจว่าชื่อ IP/SAN ตรงกับ URL

แนวทางออก local CA ของ Caddy ดู [Automatic HTTPS](https://caddyserver.com/docs/automatic-https)

## หากมือถือเข้าไม่ได้

1. ตรวจว่าเป็น Wi-Fi เดียวกันและไม่ได้เปิด AP/Client Isolation
2. ตรวจ IP ด้วย `ipconfig` และรัน start script ใหม่หาก IP เปลี่ยน
3. ถ้า timeout ทั้งพอร์ต 8080 และ 8443 ให้เปิด **PowerShell 7 แบบ Run as Administrator** แล้วรัน:

```powershell
./scripts/enable-local-https-firewall.ps1 -LanIp 192.168.1.188 -InterfaceAlias 'Wi-Fi'
```

สคริปต์เปิดเฉพาะ TCP 8080/8443 บน IP/interface นี้สำหรับเครื่องใน LocalSubnet ใช้ได้แม้ Wi-Fi ถูกจัดเป็น Public โดยไม่เปลี่ยนประเภทเครือข่ายหรือปิด firewall ถ้า policy ของหน่วยงานห้าม ให้ผู้ดูแลเครือข่ายตั้งกฎแทน

4. กล้อง/GPS ยังไม่ทำงาน: ตรวจ certificate trust, สิทธิ์ไซต์ใน Safari/Chrome, สิทธิ์ OS และ Location Services; ค้นหาสาขาเองได้เสมอ สาขาใกล้ฉันจะคำนวณระยะได้เฉพาะสาขาที่มีพิกัดจริงใน `/admin/locations`

```powershell
docker compose --env-file .env.lan-https -f docker-compose.yml -f docker-compose.https.yml ps
docker compose --env-file .env.lan-https -f docker-compose.yml -f docker-compose.https.yml logs --tail 30 https web
```

## ปิดหรือกลับ HTTP local

ตรวจ TLS chain/ชื่อ IP/ใบรับรองสาธารณะและ redirect ซ้ำได้ด้วย `node tests/local-https.check.mjs` หากตั้ง `SFS_PLAYWRIGHT_MODULE` และ `SFS_BROWSER_EXECUTABLE` จะตรวจ Login, Secure cookie, กล้องจำลอง และตำแหน่งจำลองด้วย โดยสร้างและลบบัญชีทดสอบชั่วคราว ไม่บันทึกสินค้า/รูป/สต็อก การทดสอบนี้ไม่แทนการติดตั้ง CA และทดสอบสิทธิ์บนมือถือจริง

หยุดทั้งหมดโดยเก็บฐานข้อมูลและ CA ไว้:

```powershell
docker compose --env-file .env.lan-https -f docker-compose.yml -f docker-compose.https.yml down
```

กลับโหมดเดิมหลังหยุด HTTPS:

```powershell
Remove-Item Env:APP_ORIGIN -ErrorAction SilentlyContinue
docker compose up -d
```

ถ้าตั้ง firewall rule ไว้และเลิกใช้ ให้ลบใน PowerShell Administrator:

```powershell
Remove-NetFirewallRule -Name SFS-Local-HTTPS-WiFi
```

อย่าใช้ `down -v` หากต้องการเก็บฐานข้อมูลและ CA เดิม การลบ CA volume จะทำให้ต้องติดตั้ง CA ใหม่บนอุปกรณ์
