import gzip, shutil, os

RAW_DIR = os.path.join(os.path.dirname(__file__), "raw", "kontur")
src = os.path.join(RAW_DIR, "kontur_population_DE_20231101.gpkg")
dst = os.path.join(RAW_DIR, "kontur_population_DE_20231101_real.gpkg")

print(f"Entpacke {os.path.basename(src)} ...")
with gzip.open(src, "rb") as fin, open(dst, "wb") as fout:
    shutil.copyfileobj(fin, fout)

size_mb = os.path.getsize(dst) / 1024 / 1024
print(f"Fertig: {os.path.basename(dst)} ({size_mb:.1f} MB)")
