from pathlib import Path

from django.conf import settings
from rest_framework import serializers

ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.webp'}
ALLOWED_ATTACHMENT_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | {
    '.pdf',
    '.doc',
    '.docx',
    '.xls',
    '.xlsx',
    '.csv',
    '.txt',
    '.zip',
}


def get_max_upload_size_bytes() -> int:
    max_mb = getattr(settings, 'MAX_UPLOAD_SIZE_MB', 10)
    return max_mb * 1024 * 1024


def validate_file_size(uploaded_file) -> None:
    if uploaded_file is None:
        return
    max_bytes = get_max_upload_size_bytes()
    if getattr(uploaded_file, 'size', 0) > max_bytes:
        max_mb = getattr(settings, 'MAX_UPLOAD_SIZE_MB', 10)
        raise serializers.ValidationError(
            f'El archivo excede el tamaño máximo permitido de {max_mb} MB.'
        )


def validate_file_extension(uploaded_file, allowed_extensions: set[str]) -> None:
    if uploaded_file is None:
        return
    filename = getattr(uploaded_file, 'name', '') or ''
    ext = Path(filename).suffix.lower()
    if ext not in allowed_extensions:
        allowed_list = ', '.join(sorted(allowed_extensions))
        raise serializers.ValidationError(
            f'Extensión de archivo no permitida ({ext or "sin extensión"}). '
            f'Formatos permitidos: {allowed_list}.'
        )


def validate_image_upload(uploaded_file) -> None:
    validate_file_size(uploaded_file)
    validate_file_extension(uploaded_file, ALLOWED_IMAGE_EXTENSIONS)


def validate_attachment_upload(uploaded_file) -> None:
    validate_file_size(uploaded_file)
    validate_file_extension(uploaded_file, ALLOWED_ATTACHMENT_EXTENSIONS)
