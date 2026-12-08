# Raspberry Pi deployment runbook

How to put the farm ERP on the Raspberry Pi, publish it through Cloudflare Tunnel,
update it, and recover it. The files referred to live in `deploy/`.

Assumed below: Raspberry Pi OS Lite 64-bit booting from the SSD, user `pi`, the app in
`/home/pi/erp-app`, backups in `/home/pi/erp-backups`, service name `organic-farm`.
If any of these differ, change `deploy/organic-farm.service` to match and set `APP_DIR`
or `SERVICE` when running `install-release.sh`.

## 1. First install

On the Pi:

```bash
sudo apt update && sudo apt install -y python3-venv sqlite3
mkdir -p /home/pi/erp-app && chmod 700 /home/pi/erp-app
mkdir -m 700 -p /home/pi/erp-backups
python3 -m venv /home/pi/erp-app/.venv
```

On Windows, build a release and copy it over:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\make-release.ps1
scp releases\organic-farm-<commit>.tar.gz pi@pi.local:~
```

On the Pi, unpack the first release by hand, then write `.env`:

```bash
cd /home/pi/erp-app
tar -xzf ~/organic-farm-<commit>.tar.gz
.venv/bin/pip install -r backend/requirements.txt
cp .env.example .env && chmod 600 .env
nano .env
```

Set at least the following in `.env`. Generate secrets on the Pi itself and never paste them into chat or commit them:

| Setting | Value |
|---|---|
| `APP_ENV` | `production` |
| `DATABASE_URL` | `sqlite:///./erp.db` (a new database; never copy a development one) |
| `JWT_SECRET` | 48+ random characters: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ENCRYPTION_KEY` | the farm owner's Fernet key (see below) |
| `BACKUP_DIR` | `/home/pi/erp-backups` |
| `TRUSTED_PROXY_IPS` | `127.0.0.1/32` once cloudflared runs on this Pi (step 3) |
| `CORS_ORIGINS` | the public `https://` address of the tunnel |
| `INITIAL_OWNER_PASSWORD`, `INITIAL_DEVELOPER_PASSWORD` | first-start passwords; remove them after step 2 |

**ENCRYPTION_KEY** belongs to the farm owner. Generate it with
`.venv/bin/python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`,
and have the owner keep a copy off this Pi (a password manager or a printed sheet in a safe place).
Backups keep encrypted fields encrypted: without this key, neither the database nor any backup can be read.

Check the setup, then install and start the service:

```bash
cd /home/pi/erp-app/backend && ../.venv/bin/python -m scripts.preflight
sudo cp /home/pi/erp-app/deploy/organic-farm.service /etc/systemd/system/
sudo mkdir -p /etc/systemd/journald.conf.d
sudo cp /home/pi/erp-app/deploy/journald-organic-farm.conf /etc/systemd/journald.conf.d/organic-farm.conf
sudo systemctl restart systemd-journald
sudo systemctl daemon-reload && sudo systemctl enable --now organic-farm
curl -fsS http://127.0.0.1:8000/health
```

Fix every `FAIL` that preflight reports before starting. `WARN` lines are worth reading;
the `ENCRYPTION_KEY` reminder always shows.

## 2. Before opening the tunnel

1. From Windows, reach the Pi over SSH only: `ssh -N -L 8000:127.0.0.1:8000 pi@pi.local`, then open `http://127.0.0.1:8000`.
2. Log in as owner and developer and **change both passwords** in Settings (ตั้งค่า), card บัญชีของฉัน.
3. Give every developer an account of their own and disable the shared one (section 8):
   `scripts.users add <name> --role developer` for each, then `scripts.users disable developer`.
4. Remove `INITIAL_OWNER_PASSWORD` and `INITIAL_DEVELOPER_PASSWORD` from `.env`, then `sudo systemctl restart organic-farm`.
5. Time a login. If it feels slow, lower `PASSWORD_HASH_ITERATIONS` (not below 100000); preflight prints the time one hash takes.
6. `cd backend && ../.venv/bin/python -m scripts.check_decrypt ../erp.db` reports `fail=0` everywhere.
7. `../.venv/bin/python -m scripts.db_backup create`, then `list` and `verify` on the new file.

## 3. Cloudflare Tunnel

Install `cloudflared` from Cloudflare's package repository for Debian (arm64), then:

```bash
cloudflared tunnel login
cloudflared tunnel create organic-farm
cloudflared tunnel route dns organic-farm <hostname>
sudo mkdir -p /etc/cloudflared
sudo cp ~/.cloudflared/<TUNNEL-UUID>.json /etc/cloudflared/
sudo cp /home/pi/erp-app/deploy/cloudflared/config.yml.example /etc/cloudflared/config.yml
sudo nano /etc/cloudflared/config.yml      # fill in the UUID and hostname
sudo cloudflared service install
```

**Confirm the tunnel's peer address before trusting it.** With `TRUSTED_PROXY_IPS` still empty,
make one failed login through the public hostname, then look at the access log:

```bash
journalctl -u organic-farm -n 20 | grep "/auth/login"
```

The address in front of `POST /auth/login` is the peer. If it is `127.0.0.1`, set
`TRUSTED_PROXY_IPS=127.0.0.1/32`, restart, and run preflight again. If it is anything else, set
exactly that address. Never trust a wider range: anyone inside it could fake `CF-Connecting-IP`.
The unit file runs Uvicorn with `--no-proxy-headers` so the peer seen by the app is the real one.

## 4. Updating

On Windows: commit, then `powershell -ExecutionPolicy Bypass -File deploy\make-release.ps1` and copy the tarball to the Pi.
On the Pi:

```bash
bash /home/pi/erp-app/deploy/install-release.sh ~/organic-farm-<commit>.tar.gz
```

The script backs up the database as `erp-pre-update-*.db` (the newest 5 are kept, apart from the nightly copies), stops the service, swaps in the new code (the previous one is
kept as `backend.prev`, `web/dist.prev`, `deploy.prev`), installs requirements if they changed,
runs preflight, starts the service and waits for `/health`. If preflight or the health check fails,
it puts the previous code back and starts it. If the new code had already migrated the database,
restore that `erp-pre-update-*.db` backup (section 6).

If the script says the unit file changed, compare and copy it yourself:
`diff deploy/organic-farm.service /etc/systemd/system/organic-farm.service`.

## 5. Backups

The service backs up the database every night (02:30 by default) into `BACKUP_DIR` and keeps
7 daily and 8 weekly copies. Check them now and then:

```bash
cd /home/pi/erp-app/backend
../.venv/bin/python -m scripts.db_backup list
journalctl -u organic-farm --since yesterday | grep -i backup
```

`BACKUP_DIR` is on the same SSD as the database, so it does not survive a dead SSD.
Copy the newest backup to another device at least weekly, for example a USB drive:

```bash
cp "$(ls -t /home/pi/erp-backups/erp-auto-*.db | head -1)" /media/pi/<usb>/
```

## 6. Restoring a backup

```bash
cd /home/pi/erp-app/backend
../.venv/bin/python -m scripts.db_backup verify /home/pi/erp-backups/erp-auto-YYYYMMDD-HHMMSS.db
sudo systemctl stop organic-farm
../.venv/bin/python -m scripts.db_backup restore /home/pi/erp-backups/erp-auto-YYYYMMDD-HHMMSS.db --yes
sudo systemctl start organic-farm
curl -fsS http://127.0.0.1:8000/health
```

Restore refuses a damaged file or one made with a different `ENCRYPTION_KEY`, and first saves the
current database as `erp-pre-restore-*.db` in `BACKUP_DIR`.

## 7. Quick checks

| What | Command |
|---|---|
| Service state | `systemctl status organic-farm` |
| Recent log | `journalctl -u organic-farm -n 100` |
| App answers | `curl -fsS http://127.0.0.1:8000/health` |
| Settings still sound | `cd backend && ../.venv/bin/python -m scripts.preflight` |
| Scheduled jobs | `journalctl -u organic-farm \| grep "Registered scheduled job"` |
| Tunnel | `systemctl status cloudflared` |
| Accounts | `cd backend && ../.venv/bin/python -m scripts.users list` |

## 8. Accounts

One account per person: the farm owner as `owner`, each developer as `developer`. There is no
sign-up page and no e-mail reset; accounts are managed here, on the Pi, by whoever can reach it
over SSH or with its own keyboard and screen. The service can keep running.

```bash
cd /home/pi/erp-app/backend
../.venv/bin/python -m scripts.users list
../.venv/bin/python -m scripts.users add <name> --role developer       # asks for the password twice
../.venv/bin/python -m scripts.users reset-password <name> --generate  # prints a new one, once
../.venv/bin/python -m scripts.users disable <name>                    # also logs it out everywhere
../.venv/bin/python -m scripts.users enable <name>
../.venv/bin/python -m scripts.users logout <name>                     # lost phone or computer
../.venv/bin/python -m scripts.users set-role <name> owner
```

- Passwords are at least 10 characters and must not contain the username. Each person changes
  their own in Settings; that logs out their other devices.
- A new phone or computer needs nothing but the username and password: no key lives on the device.
- Forgotten password: someone who can reach the Pi runs `reset-password` and hands the new one over in person.
- The last active owner cannot be disabled or turned into a developer.
- Anyone with a shell on the Pi can reset any password and can read `ENCRYPTION_KEY` in `.env`.
  That is expected: the app protects data from app users, not from whoever holds the Pi.

## 9. Recovery kit and yearly drill

Phones and computers get replaced; none of them hold anything the system needs. What cannot be
replaced is `ENCRYPTION_KEY`: if the SSD dies and no copy of the key exists, every encrypted field
in every backup is lost for good. Everything else can be rebuilt: `JWT_SECRET` can be regenerated
(everyone logs in again), passwords can be reset, SSH keys can be re-added.

**Recovery kit.** Print two copies on paper and keep them in two places (for example the owner's
safe and a trusted family member). Fill it in by hand on the Pi; never type the key into chat, e-mail or a photo.

| Item | Where it is written down |
|---|---|
| `ENCRYPTION_KEY` (the whole line from `.env`) | by hand, on the sheet |
| Where the offsite backups are (USB drive, other computer) | on the sheet |
| Pi user name and how to reach it (SSH address, or plug in a screen and keyboard) | on the sheet |
| How to reset a password: section 8 of this runbook | on the sheet |
| Who the developers are and how to contact them | on the sheet |

Keep **at least two independent ways into the Pi**: each developer's own SSH key, plus the console
(screen and keyboard, with the `pi` user's password kept in the kit). If one developer's laptop dies,
the other adds the new key; if both are gone, the console still works.

**Yearly drill** (about 20 minutes). On any computer other than the Pi:

1. Copy the newest offsite backup and a checkout of this repository there.
2. Make a `.env` with `ENCRYPTION_KEY` typed from the paper kit and `DATABASE_URL` pointing to a scratch copy.
3. `cd backend && python -m scripts.db_backup verify <the backup>` must say the canary matches the key.
4. Write the date of the drill on the kit. If step 3 fails, the key on paper is wrong: fix the kit now, while the Pi still works.
