#!/bin/sh
# Throwaway copy of ury.localhost. Only reads the source. Prints no secrets.
set -eu
export DBR="$(docker exec trevo-v16-db-1 printenv MARIADB_ROOT_PASSWORD)"
docker exec -i -e DBR trevo-v16-bench-1 python3 - <<'PY'
import json, os, secrets, shutil, subprocess, sys
base="/home/frappe/frappe-bench/sites"; src=f"{base}/ury.localhost"; dst=f"{base}/trevo-e2e.localhost"
if os.path.exists(dst): sys.exit("copy already exists; stop")
c=json.load(open(f"{src}/site_config.json"))
name="_trevo_e2e"
# Same password every time for this name: the running web server keeps the first copy's settings in memory,
# so a new random password would lock a re-made copy out until the whole bench restarts.
import hashlib
pw=hashlib.sha256((os.environ["DBR"]+name).encode()).hexdigest()[:32]
root={**os.environ,"MYSQL_PWD":os.environ["DBR"]}
def sql(q): subprocess.run(["mariadb","-h","db","-uroot"],input=q,text=True,check=True,env=root)
sql(f"CREATE DATABASE `{name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER '{name}'@'%' IDENTIFIED BY '{pw}'; GRANT ALL ON `{name}`.* TO '{name}'@'%';")
dump=subprocess.Popen(["mariadb-dump","-h","db","-u",c.get("db_user",c["db_name"]),"--single-transaction","--quick","--routines",c["db_name"]],stdout=subprocess.PIPE,env={**os.environ,"MYSQL_PWD":c["db_password"]})
subprocess.run(["mariadb","-h","db","-uroot",name],stdin=dump.stdout,check=True,env=root)
if dump.wait(): sys.exit("dump failed")
shutil.copytree(src,dst,ignore=shutil.ignore_patterns("backups","logs","locks","site_config.json"))
for d in ("logs","locks","private/backups"): os.makedirs(f"{dst}/{d}",exist_ok=True)
c.update(db_name=name,db_user=name,db_password=pw,mute_emails=1,pause_scheduler=1,host_name="http://trevo-e2e.localhost:8050")
json.dump(c,open(f"{dst}/site_config.json","w"),indent=1)
print("copy created")
PY
