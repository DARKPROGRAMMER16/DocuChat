"""DocuChat API entry point.

Starter from GUIDE step 5.6. Replace with the full app factory (CORS, Sentry,
routers, error handlers, startup tasks) from TRD §4 and §7.
"""

from fastapi import FastAPI

app = FastAPI(title="DocuChat API")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "version": "1.0.0"}
