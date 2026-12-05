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
