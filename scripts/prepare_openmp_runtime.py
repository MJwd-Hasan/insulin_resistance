from __future__ import annotations

import hashlib
import re
import site
import sys
import sysconfig
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
VENDOR_DIRECTORY = REPOSITORY_ROOT / "vendor"
VENDOR_LIBRARY = VENDOR_DIRECTORY / "libgomp.so.1"
ELF_MAGIC = b"\x7fELF"
STANDARD_SONAME = b"libgomp.so.1"
HASHED_SONAME_PATTERN = re.compile(
    rb"libgomp-[A-Za-z0-9_.+-]+\.so\.1\.0\.0"
)
PREFERRED_WHEEL_DIRECTORIES = (
    "scikit_learn.libs",
    "sklearn.libs",
    "xgboost_cpu.libs",
    "xgboost.libs",
)


def site_package_roots() -> list[Path]:
    roots: list[Path] = []
    candidates = [
        sysconfig.get_paths().get("purelib"),
        sysconfig.get_paths().get("platlib"),
        *site.getsitepackages(),
    ]
    for candidate in candidates:
        if not candidate:
            continue
        path = Path(candidate).resolve()
        if path.is_dir() and path not in roots:
            roots.append(path)
    return roots


def runtime_candidates(roots: list[Path]) -> list[Path]:
    found: list[Path] = []
    for root in roots:
        for folder in PREFERRED_WHEEL_DIRECTORIES:
            found.extend(
                path
                for path in (root / folder).glob("libgomp-*.so.1.0.0")
                if path.is_file()
            )

    priority = {
        folder: index for index, folder in enumerate(PREFERRED_WHEEL_DIRECTORIES)
    }
    return sorted(
        set(found),
        key=lambda path: (
            priority.get(path.parent.name, len(priority)),
            str(path),
        ),
    )


def system_runtime() -> Path | None:
    common_paths = [
        Path("/usr/lib64/libgomp.so.1"),
        Path("/lib64/libgomp.so.1"),
        Path("/usr/lib/libgomp.so.1"),
        Path("/lib/libgomp.so.1"),
        Path("/usr/lib/x86_64-linux-gnu/libgomp.so.1"),
        Path("/lib/x86_64-linux-gnu/libgomp.so.1"),
        Path("/usr/lib/aarch64-linux-gnu/libgomp.so.1"),
        Path("/lib/aarch64-linux-gnu/libgomp.so.1"),
    ]
    for path in common_paths:
        if path.is_file():
            return path.resolve()
    return None


def rewrite_library_name(data: bytes, old_name: bytes) -> tuple[bytes, bool]:
    if old_name not in data:
        return data, False
    if len(STANDARD_SONAME) > len(old_name):
        raise RuntimeError(f"Cannot safely rewrite ELF name {old_name!r}.")
    replacement = STANDARD_SONAME + b"\0" * (
        len(old_name) - len(STANDARD_SONAME)
    )
    return data.replace(old_name, replacement), True


def main() -> None:
    if not sys.platform.startswith("linux"):
        print("OpenMP runtime preparation is only required for Linux deployments.")
        return

    roots = site_package_roots()
    candidates = runtime_candidates(roots)
    if candidates:
        source = candidates[0]
        hashed_names = {source.name.encode("utf-8")}
        source_data = source.read_bytes()
        hashed_names.update(HASHED_SONAME_PATTERN.findall(source_data))
        for old_name in hashed_names:
            source_data, _ = rewrite_library_name(source_data, old_name)
        if HASHED_SONAME_PATTERN.search(source_data):
            raise RuntimeError("Could not normalize the bundled GNU OpenMP SONAME.")
        if STANDARD_SONAME + b"\0" not in source_data:
            raise RuntimeError("The selected wheel does not expose the expected libgomp SONAME.")
        selected_bytes = source_data
        source_description = str(source)
    else:
        source = system_runtime()
        if source is None:
            raise RuntimeError(
                "No GNU OpenMP runtime was found in the installed wheels or build image."
            )
        hashed_names = set()
        selected_bytes = source.read_bytes()
        source_description = str(source)

    if not selected_bytes.startswith(ELF_MAGIC):
        raise RuntimeError("The selected GNU OpenMP runtime is not a Linux ELF library.")

    VENDOR_DIRECTORY.mkdir(parents=True, exist_ok=True)
    VENDOR_LIBRARY.write_bytes(selected_bytes)
    VENDOR_LIBRARY.chmod(0o755)

    patched_files = 0
    if hashed_names:
        for root in roots:
            for path in root.rglob("*.so*"):
                if not path.is_file():
                    continue
                try:
                    data = path.read_bytes()
                except OSError:
                    continue
                if not data.startswith(ELF_MAGIC):
                    continue
                updated = data
                changed = False
                for old_name in hashed_names:
                    updated, did_change = rewrite_library_name(updated, old_name)
                    changed = changed or did_change
                if changed:
                    path.write_bytes(updated)
                    patched_files += 1

        remaining: list[str] = []
        for root in roots:
            for path in root.rglob("*.so*"):
                if not path.is_file():
                    continue
                try:
                    data = path.read_bytes()
                except OSError:
                    continue
                if data.startswith(ELF_MAGIC) and any(
                    old_name in data for old_name in hashed_names
                ):
                    remaining.append(str(path))
        if remaining:
            raise RuntimeError(
                "Some installed native libraries still refer to the selected "
                f"wheel's hashed OpenMP runtime: {remaining[:10]}"
            )

    digest = hashlib.sha256(VENDOR_LIBRARY.read_bytes()).hexdigest()
    print(f"OpenMP runtime source: {source_description}")
    print(f"Vendored runtime: {VENDOR_LIBRARY}")
    print(f"SHA-256: {digest}")
    print(f"Normalized selected runtime references in {patched_files} ELF file(s).")
    print(f"Vendored library size: {VENDOR_LIBRARY.stat().st_size:,} bytes.")


if __name__ == "__main__":
    main()
