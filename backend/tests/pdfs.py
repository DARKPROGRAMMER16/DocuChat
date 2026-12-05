"""PDFs generated at test time with PyMuPDF (TRD §13.2); nothing binary is committed."""

import pymupdf

# One known fact per page, so later retrieval tests can check page numbers.
PAGE_FACTS = (
    "The refund window is 30 days from the date of purchase.",
    "Digital goods are not refundable once downloaded.",
    "Support is available Monday to Friday, 9am to 5pm UTC.",
)

EMPTY_PDF = (
    b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
)
CORRUPT_PDF = b"%PDF-1.7\nthis is not really a pdf \x00\x01\x02"
TEXT_FILE = b"Just a plain text file renamed to .pdf\n"


def text_pdf(pages: tuple[str, ...] = PAGE_FACTS) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((72, 72), text)
    data: bytes = doc.tobytes()
    doc.close()
    return data


def blank_pages_pdf(count: int) -> bytes:
    doc = pymupdf.open()
    for _ in range(count):
        doc.new_page()
    data: bytes = doc.tobytes()
    doc.close()
    return data


def encrypted_pdf() -> bytes:
    doc = pymupdf.open()
    doc.new_page().insert_text((72, 72), "secret")
    data: bytes = doc.tobytes(
        encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="user-pass", owner_pw="owner-pass"
    )
    doc.close()
    return data


def image_only_pdf(pages: int = 2) -> bytes:
    """Like a scan: each page is an image with no selectable text."""
    doc = pymupdf.open()
    pixmap = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 200, 200), False)
    pixmap.clear_with(180)
    for _ in range(pages):
        doc.new_page().insert_image(pymupdf.Rect(72, 72, 272, 272), pixmap=pixmap)
    data: bytes = doc.tobytes()
    doc.close()
    return data


def long_text_pdf(pages: int = 2, lines_per_page: int = 40) -> bytes:
    """Pages long enough (~3,400 characters each) to be split into several chunks."""
    doc = pymupdf.open()
    for page_number in range(1, pages + 1):
        page = doc.new_page()
        for line in range(lines_per_page):
            page.insert_text(
                (36, 40 + line * 18),
                f"Page {page_number} line {line}: the warranty covers parts and labour.",
                fontsize=9,
            )
    data: bytes = doc.tobytes()
    doc.close()
    return data
