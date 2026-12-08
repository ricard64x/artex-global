#!/usr/bin/env python3
"""Create private, writable API-recon templates without copying node_modules.

Usage: python3 /app/scripts/nandutest_prepare_recon.py TASK_WORKDIR
Existing edited files are preserved. No privileges or network access are needed.
"""
import os
from pathlib import Path
import sys

TEMPLATES = ('harvest_static.py', 'runtime_harvest.js', 'preload.js',
             'build_perm_tree.py', 'extract_route_map.py', 'spider_mpa.py')


def prepare(source, destination):
    source, destination = Path(source), Path(destination)
    destination.mkdir(parents=True, exist_ok=True, mode=0o700)
    for name in TEMPLATES:
        target = destination / name
        # Exclusive creation prevents overwriting edited files or following links.
        try:
            with target.open('xb') as out:
                out.write((source / name).read_bytes())
                os.fchmod(out.fileno(), 0o600)
        except FileExistsError:
            if target.is_symlink() or not target.is_file():
                raise ValueError(f'Unsafe existing template: {name}')
            # Repair owner permissions only on this task copy, never shared skills.
            if target.stat().st_uid != os.getuid() or target.stat().st_nlink != 1:
                raise ValueError(f'Template must be owned by the worker and not hard-linked: {name}')
            target.chmod((target.stat().st_mode & 0o755) | 0o600)
    return destination


if __name__ == '__main__':
    try:
        if len(sys.argv) != 2:
            raise ValueError('usage: nandutest_prepare_recon.py TASK_WORKDIR')
        task_root = Path('/app/data/tasks').resolve()
        work = Path(sys.argv[1]).resolve(strict=True)
        if task_root not in work.parents:
            raise ValueError('TASK_WORKDIR must be an existing directory inside /app/data/tasks')
        dest = work / 'recon'
        if dest.is_symlink():
            raise ValueError('recon must not be a symlink')
        source = Path(__file__).resolve().parents[1] / 'skills/api-recon/scripts'
        prepare(source, dest)
        print(f'Ready: {dest}. Use python3 for .py and node for .js. Shared dependencies use NODE_PATH.')
    except (OSError, ValueError) as e:
        print(f'[!] Workspace preparation failed: {e}', file=sys.stderr)
        sys.exit(2)
