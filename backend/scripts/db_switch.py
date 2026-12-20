#!/usr/bin/env python3
"""Rotate/migrate the production database between Neon free projects.

Why this exists: this Neon account cannot change the suspend interval
(HTTP 412), so every free project's compute runs 24/7 at 0.25 CU and
burns the ~100 CU-hour monthly quota in ~17 days. Rotation is therefore
routine operations, not an emergency procedure. See
docs/DB_ROTATION_RUNBOOK.md for the full runbook and current dates.

Env files use the discrete vars Django actually reads (base.py):
DATABASE_HOST, DATABASE_USER, DATABASE_PASSWORD, DATABASE_NAME
(+ optional DATABASE_PORT / DATABASE_SSLMODE). The Vercel marketplace
DATABASE_URL/POSTGRES_* vars are NOT read by Django -- ignore them.

Usage:
  python scripts/db_switch.py health  --env-file source.env
  python scripts/db_switch.py dump    --env-file source.env --out dump.json
  python scripts/db_switch.py load    --env-file target.env --dump dump.json \
                                      --confirm-target-host <exact DATABASE_HOST>
  python scripts/db_switch.py verify  --source-env source.env --target-env target.env
  python scripts/db_switch.py print-env-commands --env-file target.env
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
CORE_TABLES = [
    "catalog_products", "catalog_categories", "catalog_productvariant",
    "accounts_users", "orders_order", "nobleseek_article",
    "analytics_trackedevent", "core_storeconfiguration",
]


def load_env_file(path):
    env = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def db_url(env):
    if env.get("DATABASE_URL"):
        return env["DATABASE_URL"]
    return (
        f"postgresql://{env['DATABASE_USER']}:{env['DATABASE_PASSWORD']}"
        f"@{env['DATABASE_HOST']}:{env.get('DATABASE_PORT', '5432')}"
        f"/{env['DATABASE_NAME']}?sslmode={env.get('DATABASE_SSLMODE', 'require')}"
    )


def run_manage(env, *args):
    full_env = {**os.environ, **env, "PYTHONUTF8": "1",
                "DJANGO_SETTINGS_MODULE": "config.settings.dev"}
    print("+ manage.py " + " ".join(args))
    result = subprocess.run(
        [sys.executable, "manage.py", *args],
        cwd=BACKEND, env=full_env, check=True,
    )
    return result


def core_counts(env):
    import psycopg

    counts = {}
    with psycopg.connect(db_url(env), connect_timeout=15) as conn:
        with conn.cursor() as cur:
            for table in CORE_TABLES:
                cur.execute(f"SELECT count(*) FROM {table}")
                counts[table] = cur.fetchone()[0]
            cur.execute("SELECT pg_database_size(current_database())")
            counts["_db_size_bytes"] = cur.fetchone()[0]
            cur.execute(
                "SELECT app || '.' || name FROM django_migrations ORDER BY id DESC LIMIT 1"
            )
            counts["_latest_migration"] = cur.fetchone()[0]
    return counts


def cmd_health(args):
    env = load_env_file(args.env_file)
    print(f"host: {env.get('DATABASE_HOST')}")
    for key, value in core_counts(env).items():
        print(f"{key}: {value}")


def cmd_dump(args):
    env = load_env_file(args.env_file)
    out = Path(args.out)
    run_manage(
        env, "dumpdata", "--natural-foreign",
        "--exclude", "contenttypes", "--exclude", "auth.permission",
        "-o", str(out),
    )
    print(f"dump written: {out} ({out.stat().st_size:,} bytes)")


def cmd_load(args):
    env = load_env_file(args.env_file)
    if env.get("DATABASE_HOST") != args.confirm_target_host:
        sys.exit(
            "Refusing to load: --confirm-target-host does not match "
            f"DATABASE_HOST in {args.env_file}. Type the exact host to proceed."
        )
    dump = Path(args.dump)
    if not dump.exists():
        sys.exit(f"Dump not found: {dump}")
    run_manage(env, "migrate", "--noinput")
    run_manage(env, "flush", "--noinput")
    run_manage(env, "loaddata", str(dump))
    # loaddata leaves sequences behind; reset them from Django's own SQL.
    full_env = {**os.environ, **env, "PYTHONUTF8": "1",
                "DJANGO_SETTINGS_MODULE": "config.settings.dev"}
    seq_sql = subprocess.run(
        [sys.executable, "manage.py", "sqlsequencereset",
         "catalog", "accounts", "storefront", "nobleseek", "orders", "core",
         "food", "analytics", "chat", "printing", "inventory", "purchasing",
         "storeops"],
        cwd=BACKEND, env=full_env, capture_output=True, text=True, check=True,
    ).stdout
    import psycopg

    with psycopg.connect(db_url(env), connect_timeout=15) as conn:
        with conn.cursor() as cur:
            for stmt in seq_sql.split(";"):
                if stmt.strip():
                    cur.execute(stmt)
        conn.commit()
    print("load complete (migrate + flush + loaddata + sequences)")


def cmd_verify(args):
    source = core_counts(load_env_file(args.source_env))
    target = core_counts(load_env_file(args.target_env))
    ok = True
    for table in CORE_TABLES:
        match = source[table] == target[table]
        ok = ok and match
        print(f"{table}: source={source[table]} target={target[table]} {'OK' if match else 'MISMATCH'}")
    print("VERIFIED" if ok else "MISMATCHES FOUND -- do not switch production yet")
    return 0 if ok else 1


def cmd_print_env_commands(args):
    env = load_env_file(args.env_file)
    host = env.get("DATABASE_HOST", "<DATABASE_HOST>")
    print("In backend/ (values masked on purpose -- read them from your env file):")
    for name in ("DATABASE_HOST", "DATABASE_USER", "DATABASE_PASSWORD", "DATABASE_NAME"):
        print(f"  vercel env rm {name} --environment production --yes")
        print(f"  vercel env add {name} --environment production   # paste value from env file")
    print(f"Expected new host: {host}")
    print("Then redeploy fabrythingapi from a CLEAN tree (production build runs migrate).")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("health"); p.add_argument("--env-file", required=True); p.set_defaults(func=cmd_health)
    p = sub.add_parser("dump"); p.add_argument("--env-file", required=True); p.add_argument("--out", required=True); p.set_defaults(func=cmd_dump)
    p = sub.add_parser("load"); p.add_argument("--env-file", required=True); p.add_argument("--dump", required=True); p.add_argument("--confirm-target-host", required=True); p.set_defaults(func=cmd_load)
    p = sub.add_parser("verify"); p.add_argument("--source-env", required=True); p.add_argument("--target-env", required=True); p.set_defaults(func=cmd_verify)
    p = sub.add_parser("print-env-commands"); p.add_argument("--env-file", required=True); p.set_defaults(func=cmd_print_env_commands)

    args = parser.parse_args()
    sys.exit(args.func(args) or 0)


if __name__ == "__main__":
    main()
