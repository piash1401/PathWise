"""CV import and document review endpoints."""

from django.conf import settings
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .cv_parser import extract_text, parse_cv, review_cv, review_sop


def _read_upload(request):
    """Return (text, error_response). Validates size and type."""
    uploaded = request.FILES.get('file')

    if uploaded is None:
        return None, Response(
            {'error': 'Choose a file to upload.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if uploaded.size > settings.MAX_UPLOAD_BYTES:
        limit_mb = settings.MAX_UPLOAD_BYTES // (1024 * 1024)
        return None, Response(
            {'error': f'The file is too large. The limit is {limit_mb} MB.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        return extract_text(uploaded), None
    except ValueError as error:
        return None, Response(
            {'error': str(error)},
            status=status.HTTP_400_BAD_REQUEST,
        )


class CVImportView(APIView):
    """
    POST multipart "file" (PDF, DOCX or TXT).
    Returns suggested profile fields. Nothing is saved: the student reviews the
    suggestions in the form first. The uploaded file itself is not stored.
    """
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'upload'

    def post(self, request):
        text, error = _read_upload(request)
        if error:
            return error

        result = parse_cv(text)
        result['message'] = (
            f'We found {len(result["found"])} detail(s) in your CV. '
            'Please check each one before saving.'
        )
        return Response(result, status=status.HTTP_200_OK)


class DocumentReviewView(APIView):
    """
    POST doc_type = "cv" or "sop", with either a "file" upload or a "text" field.
    Optional "style" for CVs: general, us, canada, uk, europe.
    """
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'upload'

    def post(self, request):
        doc_type = str(request.data.get('doc_type', '')).lower()

        if doc_type not in ('cv', 'sop'):
            return Response(
                {'error': 'doc_type must be "cv" or "sop".'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if request.FILES.get('file'):
            text, error = _read_upload(request)
            if error:
                return error
        else:
            text = request.data.get('text', '')
            if not isinstance(text, str) or len(text.strip()) < 100:
                return Response(
                    {'error': 'Paste at least 100 characters of text or upload a file.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            text = text[:30000]

        if doc_type == 'cv':
            style = str(request.data.get('style', 'general')).lower()
            if style not in ('general', 'us', 'canada', 'uk', 'europe'):
                style = 'general'
            return Response(review_cv(text, style))

        return Response(review_sop(text))
