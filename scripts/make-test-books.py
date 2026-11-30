"""Uçtan uca testler için küçük deneme kitapları üretir: e2e/fixtures/test-book.epub ve test-book.pdf.

Metin bu proje için yazıldı (telif sorunu yok). Yeniden üretmek için:  python scripts/make-test-books.py
Sahte Gutenberg modu (GUTENBERG_MOCK / ef-gutenberg-mock) içe aktarmada test-book.epub'ı kullanır.
"""
import os
import zipfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "e2e", "fixtures")

CH1 = [
    "Mina lived in a small house near the river.",
    "Every evening she carried an old lantern to the garden.",
    "The lantern was heavy, but its light was warm and kind.",
]
CH2 = [
    "One night the river was very loud.",
    "Mina walked to the water and saw a tiny boat.",
    "She smiled, because the boat was carrying her lost lantern home.",
]


def xhtml(title, paras):
    body = "\n".join(f"    <p>{p}</p>" for p in paras)
    return f"""<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
  <head><title>{title}</title></head>
  <body>
    <h1>{title}</h1>
{body}
  </body>
</html>
"""


def make_epub(path):
    container = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
"""
    opf = """<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:englishforge:test-book</dc:identifier>
    <dc:title>The Lantern</dc:title>
    <dc:creator>Test Author</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-11-30T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>
"""
    nav = """<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en">
  <head><title>Contents</title></head>
  <body>
    <nav epub:type="toc"><ol>
      <li><a href="ch1.xhtml">Chapter One</a></li>
      <li><a href="ch2.xhtml">Chapter Two</a></li>
    </ol></nav>
  </body>
</html>
"""
    with zipfile.ZipFile(path, "w") as z:
        z.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        z.writestr("META-INF/container.xml", container, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/content.opf", opf, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/nav.xhtml", nav, compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/ch1.xhtml", xhtml("Chapter One", CH1), compress_type=zipfile.ZIP_DEFLATED)
        z.writestr("OEBPS/ch2.xhtml", xhtml("Chapter Two", CH2), compress_type=zipfile.ZIP_DEFLATED)


def pdf_text(lines):
    out = ["BT", "/F1 16 Tf", "72 720 Td", "22 TL"]
    for line in lines:
        safe = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        out.append(f"({safe}) Tj T*")
    out.append("ET")
    return "\n".join(out).encode("latin-1")


def make_pdf(path):
    pages = [CH1, CH2]
    objects = []  # (num, bytes)
    # 1 catalog, 2 pages, 3 font, then per page: page obj + content obj
    kids = []
    num = 4
    page_objs = []
    for lines in pages:
        content = pdf_text(lines)
        page_num, content_num = num, num + 1
        num += 2
        kids.append(f"{page_num} 0 R")
        page_objs.append((page_num, f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {content_num} 0 R >>".encode()))
        page_objs.append((content_num, b"<< /Length " + str(len(content)).encode() + b" >>\nstream\n" + content + b"\nendstream"))
    objects.append((1, b"<< /Type /Catalog /Pages 2 0 R >>"))
    objects.append((2, f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(pages)} >>".encode()))
    objects.append((3, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"))
    objects.extend(page_objs)
    objects.append((num, b"<< /Title (The Lantern PDF) /Author (Test Author) >>"))
    info_num = num

    data = bytearray(b"%PDF-1.4\n")
    offsets = {}
    for n, body in sorted(objects):
        offsets[n] = len(data)
        data += f"{n} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(data)
    total = max(offsets) + 1
    data += f"xref\n0 {total}\n".encode()
    data += b"0000000000 65535 f \n"
    for n in range(1, total):
        data += f"{offsets[n]:010d} 00000 n \n".encode()
    data += f"trailer\n<< /Size {total} /Root 1 0 R /Info {info_num} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    with open(path, "wb") as f:
        f.write(data)


if __name__ == "__main__":
    os.makedirs(ROOT, exist_ok=True)
    make_epub(os.path.join(ROOT, "test-book.epub"))
    make_pdf(os.path.join(ROOT, "test-book.pdf"))
    print("ok: e2e/fixtures/test-book.epub, test-book.pdf")
