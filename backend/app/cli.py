"""Lệnh vận hành.

python -m app.cli bootstrap-db | prepare-db | seed | create-admin | run-digest | check-ai
"""

import asyncio
import os
import subprocess
import sys
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Annotated

import typer
from pydantic import TypeAdapter, ValidationError

from app.container import Container, build_container
from app.core.config import Settings, get_settings
from app.core.db_roles import RolePasswords, bootstrap_roles
from app.core.errors import AppError
from app.core.logging import configure_logging
from app.core.schemas import Email
from app.modules.ai.public import (
    AiError,
    AnonymizedMessage,
    LLMProvider,
    build_image_provider,
    build_provider,
)
from app.modules.configuration.public import seed_defaults
from app.modules.games.public import image_type, seed_fortune_quotes, shrink
from app.modules.notifications.public import SmtpMailer, dispatch_outbox
from app.modules.safety.public import seed_keywords
from app.modules.workforce.public import AdminExistsError, bootstrap_admin

cli = typer.Typer(no_args_is_help=True, add_completion=False)


def _run[T](job: Callable[[Container], Awaitable[T]]) -> T:
    async def main() -> T:
        container = build_container(get_settings(), pooled=False)
        try:
            return await job(container)
        finally:
            await container.close()

    return asyncio.run(main())


@cli.command("bootstrap-db")
def bootstrap_db() -> None:
    """Tạo ba role tách quyền trên PostgreSQL không có superuser (Render). Chạy lại được.

    Đọc DATABASE_ADMIN_URL (chủ cơ sở dữ liệu) và WW_MIGRATOR_PASSWORD, WW_APP_PASSWORD,
    WW_RETENTION_PASSWORD.
    """
    names = (
        "DATABASE_ADMIN_URL",
        "WW_MIGRATOR_PASSWORD",
        "WW_APP_PASSWORD",
        "WW_RETENTION_PASSWORD",
    )
    missing = [name for name in names if not os.environ.get(name)]
    if missing:
        typer.echo("Thiếu biến môi trường: " + ", ".join(missing), err=True)
        raise typer.Exit(2)
    passwords = RolePasswords(
        migrator=os.environ["WW_MIGRATOR_PASSWORD"],
        app=os.environ["WW_APP_PASSWORD"],
        retention=os.environ["WW_RETENTION_PASSWORD"],
    )
    asyncio.run(bootstrap_roles(os.environ["DATABASE_ADMIN_URL"], passwords))
    typer.echo("Đã tạo hoặc cập nhật ba role ww_migrator, ww_app, ww_retention.")


@cli.command("prepare-db")
def prepare_db() -> None:
    """Trước mỗi lần chạy bản mới trên Render: bootstrap-db, alembic upgrade head, rồi seed."""
    bootstrap_db()
    upgrade = [sys.executable, "-m", "alembic", "upgrade", "head"]
    if subprocess.run(upgrade, check=False).returncode != 0:  # noqa: S603 - lệnh cố định
        typer.echo("Nâng cấp cơ sở dữ liệu thất bại.", err=True)
        raise typer.Exit(1)
    seed()


@cli.command()
def seed() -> None:
    """Nạp tham số, đường dây nóng, câu hỏi mẫu, từ khóa, câu quẻ còn thiếu. Chạy lại được."""

    async def job(container: Container) -> None:
        async with container.session_factory() as db:
            await seed_defaults(db)
            await seed_keywords(db)
            await seed_fortune_quotes(db)

    _run(job)
    typer.echo("Đã nạp dữ liệu khởi tạo.")


async def probe_image(settings: Settings, data: bytes) -> tuple[str | None, bytes | None]:
    """Gửi ảnh cho model ảnh một lần. Trả (tên lỗi, ảnh kết quả); tên lỗi `None` là đạt."""
    provider = build_image_provider(settings)
    if provider is None:
        return "TatTinhNang (chưa đặt LLM_IMAGE_MODEL)", None
    try:
        mime = image_type(data)
    except AppError:
        return "SaiLoaiAnh (chỉ nhận PNG, JPEG, WebP tối đa 10 MB)", None
    try:
        result = await provider.generate_childhood(data, mime)
    except AiError as exc:
        return type(exc).__name__, None
    try:
        return None, shrink(result)
    except OSError:
        return "AnhKetQuaHong", None


async def probe_ai(ai: LLMProvider) -> dict[str, str | None]:
    """Gọi mỗi việc AI một lần bằng câu giả. Giá trị là tên lỗi, `None` là đạt."""
    history = [AnonymizedMessage("user", "Tuần này mình nhiều việc nên hơi mệt.")]

    async def reply() -> None:
        if not "".join([chunk async for chunk in ai.stream_reply(history)]).strip():
            raise AiError("Trả lời rỗng.")

    jobs: dict[str, Callable[[], Awaitable[object]]] = {
        "phan-loai-nguy-co": lambda: ai.classify_risk(history),
        "tra-loi-chat": reply,
        "tom-tat": lambda: ai.summarize(history),
    }
    results: dict[str, str | None] = {}
    for name, job in jobs.items():
        try:
            await job()
        except AiError as exc:
            results[name] = type(exc).__name__
        else:
            results[name] = None
    return results


@cli.command("check-ai")
def check_ai(
    image: Annotated[
        Path | None,
        typer.Option(
            help="Thử thêm model ảnh (LLM_IMAGE_MODEL) bằng tệp ảnh này. Chỉ dùng ảnh khuôn mặt "
            "tổng hợp, không dùng ảnh người thật.",
            exists=True,
            dir_okay=False,
        ),
    ] = None,
) -> None:
    """Thử khóa và model AI đang cấu hình: tốn ba lượt gọi (bốn với --image), không in khóa."""
    settings = get_settings()
    configure_logging(settings.log_level)
    typer.echo(
        f"AI_BACKEND={settings.ai_backend} chat={settings.llm_chat_model} "
        f"sos={settings.llm_sos_model} tom-tat={settings.llm_summary_model} "
        f"anh={settings.llm_image_model or '(tắt)'}"
    )
    results = asyncio.run(probe_ai(build_provider(settings)))
    if image is not None:
        error, picture = asyncio.run(probe_image(settings, image.read_bytes()))
        results["tao-anh"] = error
        if picture is not None:
            output = image.with_name(f"{image.stem}-luc-nho.png")
            output.write_bytes(picture)
            typer.echo(f"Đã lưu ảnh kết quả: {output}")
    for name, error in results.items():
        typer.echo(f"{name}: {'đạt' if error is None else 'LỖI ' + error}")
    if any(results.values()):
        raise typer.Exit(1)


@cli.command("create-admin")
def create_admin(
    email: Annotated[str, typer.Option(help="Email công ty của Quản trị")],
    full_name: Annotated[str, typer.Option(help="Họ tên")],
) -> None:
    """Tạo Quản trị chờ kích hoạt và in mã mời ra màn hình."""
    try:
        address = TypeAdapter(Email).validate_python(email)
    except ValidationError:
        typer.echo("Email không đúng định dạng.", err=True)
        raise typer.Exit(2) from None
    name = full_name.strip()
    if not 1 <= len(name) <= 150:
        typer.echo("Họ tên phải có từ 1 đến 150 ký tự.", err=True)
        raise typer.Exit(2)

    async def job(container: Container) -> str:
        async with container.session_factory() as db:
            issued = await bootstrap_admin(db, container.accounts, email=address, full_name=name)
            return issued.code

    try:
        code = _run(job)
    except AdminExistsError:
        typer.echo("Email này đã thuộc một tài khoản khác hoặc đã kích hoạt.", err=True)
        raise typer.Exit(1) from None
    typer.echo(f"Mã mời: {code}")
    typer.echo(f"Kích hoạt trong 72 giờ tại: {get_settings().public_base_url}/activate")


@cli.command("run-digest")
def run_digest(
    now: Annotated[
        bool, typer.Option("--now", help="Gom ngay, không đợi mốc 08:00 hay 13:30")
    ] = False,
) -> None:
    """Chạy tay tác vụ email gom đầu ca và nhắc việc, rồi gửi ngay các email đang chờ."""

    async def job(container: Container) -> tuple[int, int]:
        async with container.session_factory() as db:
            queued = await container.digest.run(db, everything=now)
        async with container.session_factory() as db:
            mailer = SmtpMailer(container.settings)
            sent = await dispatch_outbox(db, container.cipher, mailer, container.clock)
        return queued, sent

    queued, sent = _run(job)
    typer.echo(f"Đã xếp {queued} email gom và nhắc việc, gửi {sent} email đang chờ.")


if __name__ == "__main__":
    cli()
