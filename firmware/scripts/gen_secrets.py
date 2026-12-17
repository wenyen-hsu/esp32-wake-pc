"""Generate include/secrets.h from ../.env before each build (never committed)."""
import os
Import("env")  # noqa: F821  (PlatformIO SCons)

KEYS = ["WIFI_SSID", "WIFI_PASSWORD", "MAC_PASSWORD", "ESP_TOKEN", "SERVER_HOST", "SERVER_PORT"]
root = os.path.abspath(os.path.join(env["PROJECT_DIR"], ".."))  # noqa: F821
values = {}
path = os.path.join(root, ".env")
if os.path.exists(path):
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            values[k.strip()] = v

def c_str(v):
    return '"' + v.replace("\\", "\\\\").replace('"', '\\"') + '"'

out = ["// GENERATED from .env by scripts/gen_secrets.py. Do not commit."]
for k in KEYS:
    v = values.get(k, "")
    if k == "SERVER_PORT":
        out.append(f"#define {k} {v if v.isdigit() else 0}")
    else:
        out.append(f"#define {k} {c_str(v)}")
dest = os.path.join(env["PROJECT_DIR"], "include", "secrets.h")  # noqa: F821
os.makedirs(os.path.dirname(dest), exist_ok=True)
new = "\n".join(out) + "\n"
if not os.path.exists(dest) or open(dest, encoding="utf-8").read() != new:
    open(dest, "w", encoding="utf-8").write(new)
