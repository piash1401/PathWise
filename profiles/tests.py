import io

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from .cv_parser import parse_cv, review_cv, review_sop, split_sections

SAMPLE_CV = """Habibur Rahman Piash
piash@example.com | +880 1712-345678 | github.com/piash1401

Education
B.Sc. in Software Engineering
Daffodil International University, Dhaka, Bangladesh
2023 - 2027 (Expected)
CGPA: 3.94/4.00

Experience
Backend Intern, Example Soft Ltd, Jun 2025 - Aug 2025
- Built REST APIs and reduced response time by 30%
- Designed a database schema used by 200+ users

Projects
Wellness Buddy: PHP and MySQL wellness tracker
PathWise: Django study-abroad planner

Skills
Programming: Python, Django, JavaScript, SQL
Tools: Git, Docker

Languages
IELTS Academic: Overall 7.5
"""


def make_pdf(lines):
    """Build a tiny valid PDF so we can test real PDF reading without extra libraries."""
    escaped = [line.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)') for line in lines]
    body = '\n'.join(f'({line}) Tj T*' for line in escaped)
    content = f'BT /F1 11 Tf 50 780 Td 14 TL\n{body}\nET'
    objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R '
        '/Resources << /Font << /F1 5 0 R >> >> >>',
        f'<< /Length {len(content)} >>\nstream\n{content}\nendstream',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ]
    out = b'%PDF-1.4\n'
    offsets = []
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f'{number} 0 obj\n{obj}\nendobj\n'.encode('latin-1')
    xref = len(out)
    out += f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'.encode()
    for offset in offsets:
        out += f'{offset:010d} 00000 n \n'.encode()
    out += (
        f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF'
    ).encode()
    return out


class CVParserTests(SimpleTestCase):

    def test_sections_are_split(self):
        sections = split_sections(SAMPLE_CV)
        for name in ('education', 'experience', 'projects', 'skills'):
            self.assertIn(name, sections)

    def test_education_fields_are_found(self):
        result = parse_cv(SAMPLE_CV)
        fields = result['fields']
        self.assertEqual(fields['highest_degree'], "Bachelor's degree")
        self.assertEqual(fields['field_of_study'], 'Software Engineering')
        self.assertEqual(fields['institution'], 'Daffodil International University')
        self.assertEqual(fields['graduation_year'], 2027)
        self.assertEqual(fields['grade'], '3.94')
        self.assertEqual(fields['grade_scale'], '4.00')

    def test_english_phone_skills_and_experience(self):
        fields = parse_cv(SAMPLE_CV)['fields']
        self.assertEqual(fields['english_test'], 'IELTS')
        self.assertEqual(fields['overall_score'], '7.50')
        self.assertIn('+880', fields['phone'])
        self.assertIn('Python', fields['skills'])
        self.assertIn('Docker', fields['skills'])
        self.assertEqual(fields['work_experience_months'], 3)

    def test_cgpa_without_scale_defaults_to_four_with_medium_confidence(self):
        result = parse_cv('Education\nB.Sc. in Computer Science\nSome University\nCGPA: 3.50\n2024')
        self.assertEqual(result['fields']['grade_scale'], '4.00')
        self.assertEqual(result['confidence']['grade_scale'], 'medium')

    def test_missing_items_are_reported(self):
        result = parse_cv('Just a name\nand some text without any education details at all here.')
        self.assertIn('grade', result['missing'])
        self.assertIn('english_test', result['missing'])

    def test_cv_review_flags_personal_data_for_us_style(self):
        text = SAMPLE_CV + '\nDate of birth: 1 Jan 2003\nMarital status: single\n'
        review = review_cv(text, style='us')
        ids = [c['id'] for c in review['checks'] if c['status'] != 'ok']
        self.assertIn('personal_data', ids)

    def test_good_cv_scores_reasonably(self):
        self.assertGreaterEqual(review_cv(SAMPLE_CV)['score'], 60)

    def test_sop_review_detects_generic_opening(self):
        text = ('Since childhood I have been passionate about computers. ' * 40)
        review = review_sop(text)
        self.assertIn('generic', [c['id'] for c in review['checks']])


class ProfileApiTests(TestCase):

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = User.objects.create_user('student@example.com', 'student@example.com', 'Str0ng-pass-123')
        self.token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token.key}')

    def profile_payload(self, **extra):
        data = {
            'highest_degree': "Bachelor's degree", 'field_of_study': 'Software Engineering',
            'institution': 'Daffodil International University', 'graduation_year': 2027,
            'grade': '3.94', 'grade_scale': '4.00', 'english_test': 'IELTS', 'overall_score': '7.5',
            'annual_budget_bdt': '1500000', 'destination_preferences': ['Germany', 'USA'],
        }
        data.update(extra)
        return data

    def test_create_profile_with_usa_and_skills(self):
        response = self.client.post(
            '/api/profiles/',
            self.profile_payload(skills=['Python', ' python ', 'Django'], target_field='Data Science'),
            format='json',
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data['skills'], ['Python', 'Django'])
        self.assertEqual(response.data['profile_completion'], 100)

    def test_unknown_destination_is_rejected(self):
        response = self.client.post(
            '/api/profiles/', self.profile_payload(destination_preferences=['Mars']), format='json'
        )
        self.assertEqual(response.status_code, 400)

    def test_ielts_above_nine_is_rejected(self):
        response = self.client.post(
            '/api/profiles/', self.profile_payload(overall_score='9.5'), format='json'
        )
        self.assertEqual(response.status_code, 400)

    def test_import_cv_from_txt_returns_suggestions_and_saves_nothing(self):
        upload = SimpleUploadedFile('cv.txt', SAMPLE_CV.encode(), content_type='text/plain')
        response = self.client.post('/api/profiles/import-cv/', {'file': upload}, format='multipart')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['fields']['grade'], '3.94')
        self.assertFalse(self.user.__class__.objects.get(pk=self.user.pk).__dict__.get('student_profile'))

    def test_import_cv_from_real_pdf(self):
        pdf = make_pdf(SAMPLE_CV.split('\n'))
        upload = SimpleUploadedFile('cv.pdf', pdf, content_type='application/pdf')
        response = self.client.post('/api/profiles/import-cv/', {'file': upload}, format='multipart')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['fields']['english_test'], 'IELTS')
        self.assertEqual(response.data['fields']['grade'], '3.94')

    def test_import_cv_from_docx(self):
        from docx import Document
        document = Document()
        for line in SAMPLE_CV.split('\n'):
            document.add_paragraph(line)
        buffer = io.BytesIO()
        document.save(buffer)
        upload = SimpleUploadedFile('cv.docx', buffer.getvalue())
        response = self.client.post('/api/profiles/import-cv/', {'file': upload}, format='multipart')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['fields']['field_of_study'], 'Software Engineering')

    def test_import_rejects_wrong_type_and_empty_pdf(self):
        bad = SimpleUploadedFile('cv.exe', b'MZ....')
        self.assertEqual(
            self.client.post('/api/profiles/import-cv/', {'file': bad}, format='multipart').status_code, 400)
        broken = SimpleUploadedFile('cv.pdf', b'not really a pdf')
        self.assertEqual(
            self.client.post('/api/profiles/import-cv/', {'file': broken}, format='multipart').status_code, 400)

    def test_import_requires_login(self):
        anonymous = APIClient()
        upload = SimpleUploadedFile('cv.txt', SAMPLE_CV.encode())
        response = anonymous.post('/api/profiles/import-cv/', {'file': upload}, format='multipart')
        self.assertEqual(response.status_code, 401)

    def test_document_review_endpoint_with_pasted_sop(self):
        text = 'I studied software engineering and built several projects. ' * 20
        response = self.client.post('/api/documents/review/', {'doc_type': 'sop', 'text': text}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['doc_type'], 'sop')

    def test_document_review_validates_input(self):
        response = self.client.post('/api/documents/review/', {'doc_type': 'poem', 'text': 'x'}, format='json')
        self.assertEqual(response.status_code, 400)
        response = self.client.post('/api/documents/review/', {'doc_type': 'cv', 'text': 'short'}, format='json')
        self.assertEqual(response.status_code, 400)


class AuthTests(TestCase):

    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_register_login_logout_flow(self):
        response = self.client.post('/api/auth/register/', {
            'full_name': 'Test Student', 'email': 'Test@Example.com', 'password': 'Str0ng-pass-123',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data['user']['email'], 'test@example.com')

        login = self.client.post('/api/auth/login/', {
            'email': 'TEST@example.com', 'password': 'Str0ng-pass-123'}, format='json')
        self.assertEqual(login.status_code, 200)

        self.client.credentials(HTTP_AUTHORIZATION=f'Token {login.data["token"]}')
        self.assertEqual(self.client.post('/api/auth/logout/').status_code, 200)
        self.assertEqual(self.client.get('/api/profiles/').status_code, 401)

    def test_passwords_are_stored_hashed(self):
        self.client.post('/api/auth/register/', {
            'full_name': 'A B', 'email': 'a@b.com', 'password': 'Str0ng-pass-123'}, format='json')
        self.assertTrue(User.objects.get(email='a@b.com').password.startswith(('pbkdf2_', 'argon2', 'scrypt')))

    def test_weak_and_duplicate_registrations_are_rejected(self):
        weak = self.client.post('/api/auth/register/', {
            'full_name': 'A B', 'email': 'a@b.com', 'password': '12345678'}, format='json')
        self.assertEqual(weak.status_code, 400)

        payload = {'full_name': 'A B', 'email': 'dup@b.com', 'password': 'Str0ng-pass-123'}
        self.assertEqual(self.client.post('/api/auth/register/', payload, format='json').status_code, 201)
        self.assertEqual(self.client.post('/api/auth/register/', payload, format='json').status_code, 400)

    def test_login_rejects_wrong_password_and_bad_types(self):
        User.objects.create_user('x@y.com', 'x@y.com', 'Str0ng-pass-123')
        wrong = self.client.post('/api/auth/login/', {'email': 'x@y.com', 'password': 'nope'}, format='json')
        self.assertEqual(wrong.status_code, 401)
        bad = self.client.post('/api/auth/login/', {'email': None, 'password': 123}, format='json')
        self.assertEqual(bad.status_code, 400)
