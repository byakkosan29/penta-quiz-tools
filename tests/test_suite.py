"""One entry point for all tests: python3 -m pytest -q"""
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent


def test_unit():
    subprocess.run(["node", "--test", "tests/unit.test.mjs"], cwd=ROOT, check=True)


def test_browser():
    subprocess.run(["node", "tests/e2e.mjs"], cwd=ROOT, check=True)
