"""Đóng gói bài nộp: báo cáo nhóm + 4 file cá nhân.

    python make_submission.py

Cần có sẵn:
    ca_nhan/<MSSV>.pdf   file cá nhân của từng thành viên (link repo + ảnh chụp submission challenge 0-5)
    report/Report.pdf    báo cáo nhóm
Tạo submission/<MSSV1>_<MSSV2>_<MSSV3>_<MSSV4>.zip.
"""
import os
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
MSSV = ["23120287", "23120288", "23120332", "23120340"]


def main():
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    name = "_".join(MSSV)
    files = {f"{m}.pdf": os.path.join(HERE, "ca_nhan", f"{m}.pdf") for m in MSSV}
    files["BaoCaoNhom_BuildADEX.pdf"] = os.path.join(HERE, "report", "Report.pdf")
    missing = [os.path.relpath(p, HERE) for p in files.values() if not os.path.isfile(p)]
    if missing:
        sys.exit("Chưa đóng gói được, còn thiếu:\n  " + "\n  ".join(missing))
    os.makedirs(os.path.join(HERE, "submission"), exist_ok=True)
    out = os.path.join(HERE, "submission", name + ".zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for arc, path in files.items():
            zf.write(path, f"{name}/{arc}")
    print(f"Bài nộp: {out} ({len(files)} file, {os.path.getsize(out) / 1e3:.0f} KB)")


if __name__ == "__main__":
    main()
