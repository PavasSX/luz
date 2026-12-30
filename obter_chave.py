"""Obtem a local_key por QR code (Smart Life / Tuya Smart), sem conta de desenvolvedor.

Uso: python obter_chave.py [codigo_do_usuario]
Usa o mesmo login da integracao Tuya do Home Assistant. Grava devices.json.
"""
import json
import sys
import time
from pathlib import Path

import qrcode
from tuya_sharing import LoginControl, Manager

# Identificadores publicos da integracao Tuya do Home Assistant
CLIENT_ID = "HA_3y9q4ak7g4ephrvke"
SCHEMA = "haauthorize"
OUT = Path(__file__).with_name("devices.json")


def show_qr(token):
    qr = qrcode.QRCode(border=2)
    qr.add_data(f"tuyaSmart--qrLogin?token={token}")
    qr.print_ascii(invert=True)


def wait_login(login, token, user_code, timeout=120):
    end = time.time() + timeout
    while time.time() < end:
        ok, info = login.login_result(token, CLIENT_ID, user_code)
        if ok:
            return info
        time.sleep(2)
    sys.exit("Tempo esgotado. Rode de novo para gerar outro QR code.")


def save(devices):
    data = [{"id": d.id, "name": d.name, "key": d.local_key} for d in devices]
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    for d in data:
        print(f"- {d['name']} | id {d['id']} | chave {'OK' if d['key'] else 'AUSENTE'}")
    print(f"{len(data)} dispositivo(s) em {OUT.name}. Nao compartilhe esse arquivo.")


def main():
    if len(sys.argv) > 2:
        sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    user_code = (sys.argv[1] if len(sys.argv) == 2 else input("Codigo do usuario: ")).strip()
    if not user_code:
        sys.exit("Nenhum codigo digitado.")
    login = LoginControl()
    resp = login.qr_code(CLIENT_ID, SCHEMA, user_code)
    if not resp.get("success"):
        sys.exit(f"A Tuya recusou o codigo: {resp.get('msg')} ({resp.get('code')})")
    token = resp["result"]["qrcode"]
    show_qr(token)
    print("Leia o QR code com o app e confirme o login (2 minutos)...")
    info = wait_login(login, token, user_code)
    manager = Manager(CLIENT_ID, user_code, info["terminal_id"], info["endpoint"],
                      {k: info[k] for k in ("t", "uid", "expire_time", "access_token", "refresh_token")})
    manager.update_device_cache()
    if not manager.device_map:
        sys.exit("Login OK, mas nenhum dispositivo nessa conta.")
    save(manager.device_map.values())


if __name__ == "__main__":
    main()
