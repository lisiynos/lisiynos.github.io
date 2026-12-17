"""Compile the examples as printed, run the tests and verify the downloadable project.

Run with a stable Rust toolchain, Cargo, BeautifulSoup and lxml. Cargo needs Tokio
for the async chapter. Use --write-zip after changing the files in project.html.
"""
import argparse
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from bs4 import BeautifulSoup

BOOK = Path(__file__).resolve().parents[2] / "rust"
ARCHIVE = BOOK / "tablo.zip"


def chapter(name):
    return BeautifulSoup((BOOK / name).read_text(encoding="utf-8"), "lxml")


def compile_source(source, output, edition, *options):
    run(["rustc", "--edition", edition, "-Dwarnings", "-O", source, "-o", output, *options], check=True)


def check_examples(work, edition):
    output = work / "demo"
    count = 0
    for page in sorted(BOOK.glob("*.html")):
        if page.name == "async.html":
            continue
        examples = chapter(page.name).select("code.language-rust:not([data-file])")
        for index, code in enumerate(examples, 1):
            source = work / f"{page.stem}_{index}.rs"
            source.write_text(code.get_text(), encoding="utf-8")
            compile_source(source, output, edition)
            run([output], check=True, capture_output=True, timeout=10)
            count += 1
            if code.has_attr("data-tests"):
                compile_source(source, output, edition, "--test")
                run([output], check=True, timeout=10)
    print(f"Rust {edition}: {count} standalone programs passed")


def check_local_files(work, edition):
    # Follow the module extraction exercise: expose scoring in a library named practice.
    modules = chapter("modules.html")
    library = modules.select_one("[data-tests]").get_text().split("fn main()")[0]
    source = work / "practice.rs"
    source.write_text(library.replace("mod scoring", "pub mod scoring", 1), encoding="utf-8")
    lib = work / "libpractice.rlib"
    compile_source(source, lib, edition, "--crate-type=lib")
    source = work / "public.rs"
    source.write_text(modules.select_one("[data-file]").get_text(), encoding="utf-8")
    compile_source(source, work / "public", edition, "--test", "--extern", f"practice={lib}")
    run([work / "public"], check=True)

    page = chapter("io.html")
    source = work / "rows.rs"
    source.write_text(page.select_one("[data-file]").get_text(), encoding="utf-8")
    cli = work / "rows"
    compile_source(source, cli, edition)
    scores = page.select_one("#scores").get_text()
    path = work / "scores.txt"
    path.write_text(scores, encoding="utf-8")
    for args, data in [([cli, path], ""), ([cli], scores)]:
        result = run(args, input=data, text=True, capture_output=True, check=True, timeout=10)
        assert result.stdout == "1 | Мира 70\n3 | Лев 80\n"


def check_async(work, edition):
    page = chapter("async.html")
    dependency = page.select_one("#tokio-dependency").get_text()
    (work / "Cargo.toml").write_text(
        f'[package]\nname = "waiting"\nversion = "0.1.0"\nedition = "{edition}"\n'
        f"[dependencies]\n{dependency}\n", encoding="utf-8",
    )
    source = work / "src" / "main.rs"
    source.parent.mkdir()
    for code in page.select("code.language-rust"):
        source.write_text(code.get_text(), encoding="utf-8")
        run(["cargo", "run", "--quiet"], cwd=work, check=True, timeout=120)


def check_project(work, write_zip):
    page = chapter("project.html")
    files = {block["data-file"]: block.get_text() + "\n" for block in page.select("[data-file]")}
    for name, text in files.items():
        path = work / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    run(["cargo", "test", "--quiet"], cwd=work, check=True)
    command = ["cargo", "run", "--quiet", "--", "scores.txt"]
    demo = run(command, cwd=work, check=True, capture_output=True, text=True)
    assert demo.stdout == page.select_one("#expected").get_text() + "\n"
    (work / "scores.txt").write_text("Мира 95\n\nЛев 101\n", encoding="utf-8")
    error = run(command, cwd=work, capture_output=True, text=True)
    assert error.returncode and not error.stdout and "Строка 3:" in error.stderr

    if write_zip:
        with ZipFile(ARCHIVE, "w") as archive:
            for name, text in files.items():
                archive.writestr(ZipInfo(f"tablo/{name}"), text, compress_type=ZIP_DEFLATED)
    with ZipFile(ARCHIVE) as archive:
        contents = {f"tablo/{name}": text.encode() for name, text in files.items()}
        assert {name: archive.read(name) for name in archive.namelist()} == contents, "Run with --write-zip"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--edition", choices=["2021", "2024"], default="2024")
    parser.add_argument("--write-zip", action="store_true")
    args = parser.parse_args()
    with TemporaryDirectory() as folder:
        work = Path(folder)
        os.environ["CARGO_TARGET_DIR"] = str(work / "target")
        os.environ["RUSTFLAGS"] = "-D warnings"
        check_project(work / "tablo", args.write_zip)
        check_examples(work, args.edition)
        check_local_files(work, args.edition)
        check_async(work, args.edition)


if __name__ == "__main__":
    main()
