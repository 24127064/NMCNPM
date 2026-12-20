"""One error type + handlers that produce the contract's error format."""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

CODES = {400: "BAD_REQUEST", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT"}


class AppError(Exception):
    def __init__(self, status: int, message: str, code: str | None = None, details: dict | None = None):
        self.status = status
        self.code = code or CODES.get(status, "ERROR")
        self.message = message
        self.details = details or {}


def _body(status: int, code: str, message: str, details: dict | None = None):
    content = {"error": {"code": code, "message": message, "details": details or {}}}
    return JSONResponse(status_code=status, content=content)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return _body(exc.status, exc.code, exc.message, exc.details)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_: Request, exc: StarletteHTTPException):
        return _body(exc.status_code, CODES.get(exc.status_code, "ERROR"), str(exc.detail))

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError):
        details = {}
        for err in exc.errors():
            field = ".".join(str(p) for p in err["loc"][1:]) or "body"
            details[field] = err["msg"]
        return _body(422, "VALIDATION_ERROR", "Request validation failed", details)
