"""
CV import and document review (no AI key needed).

How the CV import works
-----------------------
1. extract_text()  -> reads text from a PDF, DOCX or TXT file.
2. parse_cv()      -> finds profile details with simple, explainable rules
                      (regular expressions + keyword lists).
3. The API returns the guesses WITHOUT saving them. The student reviews and
   corrects them in the form, then saves. A CV parser is never 100% right, so
   a human always confirms.

review_cv() / review_sop() give a checklist of suggestions. They only comment
on what is there; they never invent achievements for the student.
"""

import io
import re
from datetime import date

MAX_PAGES = 12
MIN_TEXT_LENGTH = 40


# ---------------------------------------------------------------- reading files

def extract_text(uploaded_file):
    """Return plain text from an uploaded PDF, DOCX or TXT file."""
    name = (getattr(uploaded_file, 'name', '') or '').lower()
    data = uploaded_file.read()

    if name.endswith('.pdf'):
        text = _read_pdf(data)
    elif name.endswith('.docx'):
        text = _read_docx(data)
    elif name.endswith('.txt'):
        text = data.decode('utf-8', errors='ignore')
    else:
        raise ValueError('Please upload a PDF, DOCX or TXT file.')

    text = text.replace('\r', '\n').replace('\x00', '')
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text).strip()

    if len(text) < MIN_TEXT_LENGTH:
        raise ValueError(
            'We could not find readable text in this file. If it is a scanned '
            'image PDF, please upload a text-based PDF or a DOCX file.'
        )

    return text


def _read_pdf(data):
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(data))
        pages = reader.pages[:MAX_PAGES]
        return '\n'.join((page.extract_text() or '') for page in pages)
    except Exception:
        raise ValueError('This PDF could not be read. Try another file.')


def _read_docx(data):
    try:
        from docx import Document
        document = Document(io.BytesIO(data))
        parts = [paragraph.text for paragraph in document.paragraphs]

        for table in document.tables:
            for row in table.rows:
                parts.append(' | '.join(cell.text for cell in row.cells))

        return '\n'.join(parts)
    except Exception:
        raise ValueError('This DOCX file could not be read. Try another file.')


# ------------------------------------------------------------------ sections

SECTION_ALIASES = {
    'summary': ['summary', 'profile', 'objective', 'about me', 'professional summary', 'career objective'],
    'education': ['education', 'academic background', 'academic qualifications', 'qualifications', 'academic profile'],
    'experience': ['experience', 'work experience', 'employment', 'professional experience',
                   'internship', 'internships', 'employment history'],
    'projects': ['projects', 'academic projects', 'personal projects', 'selected projects'],
    'skills': ['skills', 'technical skills', 'key skills', 'core competencies',
               'skills & tools', 'skills and tools', 'technical proficiency'],
    'research': ['publications', 'research', 'research experience'],
    'certifications': ['certifications', 'certificates', 'courses', 'training', 'licenses'],
    'achievements': ['achievements', 'awards', 'honors', 'honours', 'scholarships', 'awards and honors'],
    'languages': ['languages', 'language proficiency'],
    'references': ['references'],
}

_HEADER_LOOKUP = {
    alias: section
    for section, aliases in SECTION_ALIASES.items()
    for alias in aliases
}


def split_sections(text):
    """Split CV text into {section_name: text}. Text before the first header is 'header'."""
    sections = {'header': []}
    current = 'header'

    for line in text.split('\n'):
        key = re.sub(r'[^a-z &]', '', line.strip().lower()).strip()

        if key in _HEADER_LOOKUP and len(line.strip()) <= 40:
            current = _HEADER_LOOKUP[key]
            sections.setdefault(current, [])
            continue

        sections.setdefault(current, []).append(line)

    return {name: '\n'.join(lines).strip() for name, lines in sections.items() if lines}


# ------------------------------------------------------------- field detection

EMAIL_RE = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
PHONE_RE = re.compile(r'(?<![\d.])(\+?\d[\d\s().-]{8,18}\d)(?![\d.])')

GPA_WORD_RE = re.compile(
    r'(?:CGPA|GPA|C\.G\.P\.A\.?)\s*[:=\-–]?\s*(\d{1,2}(?:\.\d{1,3})?)'
    r'(?:\s*(?:/|out of|of)\s*(\d{1,2}(?:\.\d{1,3})?))?',
    re.IGNORECASE,
)
GPA_AFTER_RE = re.compile(
    r'(\d\.\d{1,3})\s*/\s*(\d{1,2}(?:\.\d{1,3})?)\s*(?:CGPA|GPA)',
    re.IGNORECASE,
)

KNOWN_FIELDS = [
    'Computer Science and Engineering', 'Electrical and Electronic Engineering',
    'Software Engineering', 'Computer Science', 'Computer Engineering',
    'Information Technology', 'Information Systems', 'Data Science',
    'Artificial Intelligence', 'Electrical Engineering', 'Mechanical Engineering',
    'Civil Engineering', 'Industrial Engineering', 'Chemical Engineering',
    'Business Administration', 'Economics', 'Mathematics', 'Statistics',
    'Physics', 'Chemistry', 'Biotechnology', 'Pharmacy', 'Architecture',
    'Telecommunication Engineering', 'Electronics and Communication Engineering',
]

DEGREE_RULES = [
    ('PhD', re.compile(r'(?i:ph\.?\s?d\b|doctor of philosophy|doctorate)')),
    ("Master's degree", re.compile(r"(?i:master)|\bM\.?Sc\.?\b|\bMSc\b|\bM\.S\.|\bMS\b|\bM\.?Eng\b|\bMBA\b")),
    ("Bachelor's degree", re.compile(r"(?i:bachelor|undergraduate)|\bB\.?Sc\.?\b|\bBSc\b|\bB\.S\.|\bBS\b|\bB\.?Eng\b|\bB\.?Tech\b")),
]

INSTITUTION_RE = re.compile(r'\b(University|Institute|College|Academy|Polytechnic)\b', re.IGNORECASE)
YEAR_RE = re.compile(r'(?<!\d)(19[9]\d|20[0-3]\d)(?!\d)')

MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec'
MONTH_INDEX = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}
RANGE_RE = re.compile(
    rf'(?:((?:{MONTHS})[a-z]*)\.?\s+)?(\d{{4}})\s*(?:-|–|—|to)\s*'
    rf'(present|current|now|ongoing|(?:((?:{MONTHS})[a-z]*)\.?\s+)?(\d{{4}}))',
    re.IGNORECASE,
)


def _format_scale(number):
    return f'{float(number):.2f}'


def _find_gpa(text):
    match = GPA_WORD_RE.search(text)
    grade_text, scale_text = (match.group(1), match.group(2)) if match else (None, None)

    if not match:
        after = GPA_AFTER_RE.search(text)
        if after:
            grade_text, scale_text = after.group(1), after.group(2)

    if not grade_text:
        return None

    grade = float(grade_text)

    if scale_text:
        scale = float(scale_text)
        confidence = 'high'
    elif grade <= 4:
        scale, confidence = 4.0, 'medium'   # most Bangladeshi universities use 4.00
    elif grade <= 5:
        scale, confidence = 5.0, 'low'
    elif grade <= 10:
        scale, confidence = 10.0, 'low'
    else:
        return None

    if not 0 < grade <= scale:
        return None

    return _format_scale(grade), _format_scale(scale), confidence


def _find_english(text):
    candidates = []

    ielts = re.search(r'IELTS[^\n]{0,80}?(?<![\d.])([4-9]\.[05])(?![\d.])', text, re.IGNORECASE) \
        or re.search(r'IELTS[^\n\d]{0,40}(?<![\d.])([5-9])(?![\d.])', text, re.IGNORECASE)
    if ielts:
        candidates.append((ielts.start(), 'IELTS', float(ielts.group(1))))

    toefl = re.search(r'TOEFL[^\n]{0,80}?(?<![\d.])(\d{2,3})(?![\d.])', text, re.IGNORECASE)
    if toefl and 40 <= int(toefl.group(1)) <= 120:
        candidates.append((toefl.start(), 'TOEFL', float(toefl.group(1))))

    pte = re.search(r'\bPTE\b[^\n]{0,80}?(?<![\d.])(\d{2})(?![\d.])', text, re.IGNORECASE)
    if pte and 30 <= int(pte.group(1)) <= 90:
        candidates.append((pte.start(), 'PTE', float(pte.group(1))))

    if not candidates:
        return None

    _, test, score = sorted(candidates)[0]
    return test, score


def _find_degree(education_text):
    for line in education_text.split('\n'):
        for degree, pattern in DEGREE_RULES:
            if pattern.search(line):
                return degree, line

    return None, ''


def _find_field(education_text, degree_line):
    haystack = f'{degree_line}\n{education_text}'.lower()

    for field in sorted(KNOWN_FIELDS, key=len, reverse=True):
        if field.lower() in haystack:
            return field

    match = re.search(
        r'(?:\bin|\bof)\s+([A-Z][A-Za-z&]+(?:\s+(?:and|&|of)?\s*[A-Z][A-Za-z&]+){0,4})',
        degree_line,
    )
    return match.group(1).strip() if match else None


def _find_institution(education_text):
    for line in education_text.split('\n'):
        if not INSTITUTION_RE.search(line):
            continue

        parts = re.split(r'\s*[|,–—]\s*|\s+-\s+', line)
        for part in parts:
            if INSTITUTION_RE.search(part):
                cleaned = re.sub(r'\(?\b(19|20)\d{2}\b.*', '', part).strip(' -:,.()')
                if 3 <= len(cleaned) <= 120:
                    return cleaned

    return None


def _find_skills(skills_text):
    skills = []

    for line in skills_text.split('\n'):
        if ':' in line:
            line = line.split(':', 1)[1]

        for token in re.split(r'[,;|•·●▪◦\u2022]|\s{3,}', line):
            token = token.strip(' -–*')
            if 2 <= len(token) <= 40 and token.lower() not in [s.lower() for s in skills]:
                skills.append(token)

    return skills[:40]


def _experience_months(experience_text):
    total = 0
    today = date.today()

    for match in RANGE_RE.finditer(experience_text):
        start_month = MONTH_INDEX.get((match.group(1) or 'jan')[:3].lower(), 1)
        start_year = int(match.group(2))
        end_word = match.group(3).lower()

        if end_word in ('present', 'current', 'now', 'ongoing'):
            end_year, end_month = today.year, today.month
        else:
            end_year = int(match.group(5))
            end_month = MONTH_INDEX.get((match.group(4) or 'dec')[:3].lower(), 12)

        months = (end_year - start_year) * 12 + (end_month - start_month) + 1

        if 0 < months <= 120:
            total += months

    return min(total, 600)


def parse_cv(text):
    """Guess profile fields from CV text. Returns fields, confidence and what is missing."""
    sections = split_sections(text)
    education = sections.get('education', '')
    fields, confidence = {}, {}

    def put(key, value, level):
        if value not in (None, '', []):
            fields[key] = value
            confidence[key] = level

    # contact
    email = EMAIL_RE.search(text)
    for candidate in PHONE_RE.findall(text):
        digits = re.sub(r'\D', '', candidate)
        if 10 <= len(digits) <= 14:
            put('phone', re.sub(r'\s+', ' ', candidate).strip(), 'medium')
            break

    # CGPA
    gpa = _find_gpa(education or text)
    if gpa:
        put('grade', gpa[0], gpa[2])
        put('grade_scale', gpa[1], gpa[2])

    # English test
    english = _find_english(text)
    if english:
        put('english_test', english[0], 'medium')
        put('overall_score', f'{english[1]:.2f}', 'medium')

    # education details (use the whole CV if there is no Education header)
    edu_text = education or text
    degree, degree_line = _find_degree(edu_text)
    put('highest_degree', degree, 'medium')
    put('field_of_study', _find_field(edu_text, degree_line), 'medium')
    put('institution', _find_institution(edu_text), 'medium')

    years = [int(y) for y in YEAR_RE.findall(edu_text)]
    if years:
        put('graduation_year', max(years), 'low')

    # skills + experience
    put('skills', _find_skills(sections.get('skills', '')), 'medium')

    if 'experience' in sections:
        months = _experience_months(sections['experience'])
        if months:
            put('work_experience_months', months, 'low')

    important = ['highest_degree', 'field_of_study', 'institution',
                 'graduation_year', 'grade', 'english_test']
    missing = [key for key in important if key not in fields]

    return {
        'fields': fields,
        'confidence': confidence,
        'found': sorted(fields.keys()),
        'missing': missing,
        'email_in_cv': email.group(0) if email else None,
        'sections_found': [name for name in sections if name != 'header'],
    }


# ---------------------------------------------------------------- CV review

ACTION_VERBS = (
    'developed', 'built', 'designed', 'implemented', 'led', 'created', 'analyzed',
    'analysed', 'improved', 'reduced', 'increased', 'managed', 'deployed', 'optimized',
    'optimised', 'researched', 'organized', 'organised', 'trained', 'automated',
    'collaborated', 'delivered', 'wrote', 'tested',
)


def _check(check_id, status, message):
    return {'id': check_id, 'status': status, 'message': message}


def review_cv(text, style='general'):
    """Rule-based CV review. style: general | us | canada | europe | uk."""
    sections = split_sections(text)
    lower = text.lower()
    words = len(re.findall(r'\w+', text))
    checks = []

    checks.append(
        _check('email', 'ok', 'An email address is present.')
        if EMAIL_RE.search(text)
        else _check('email', 'missing', 'Add a professional email address at the top.')
    )

    has_phone = any(10 <= len(re.sub(r'\D', '', p)) <= 14 for p in PHONE_RE.findall(text))
    checks.append(
        _check('phone', 'ok', 'A phone number is present.')
        if has_phone
        else _check('phone', 'warn', 'Add a phone number with country code (for example +880...).')
    )

    for name, label, status in [
        ('education', 'Education', 'missing'),
        ('skills', 'Skills', 'warn'),
    ]:
        checks.append(
            _check(name, 'ok', f'A {label} section was found.')
            if name in sections
            else _check(name, status, f'No clear "{label}" heading found. Use a standard heading so reviewers and ATS tools find it.')
        )

    if 'projects' in sections or 'experience' in sections or 'research' in sections:
        checks.append(_check('evidence', 'ok', 'Projects, experience or research are listed.'))
    else:
        checks.append(_check('evidence', 'missing', 'Add Projects, Experience or Research. Admissions teams want evidence beyond grades.'))

    if words < 150:
        checks.append(_check('length', 'warn', f'The CV is very short ({words} words). Add detail about projects and results.'))
    elif words > 900:
        checks.append(_check('length', 'warn', f'The CV is long ({words} words). Aim for 1 to 2 pages.'))
    else:
        checks.append(_check('length', 'ok', f'Length looks reasonable ({words} words).'))

    numbers = re.findall(r'\b\d+(?:\.\d+)?\s?(?:%|\+|x|users|students|ms|k\b)', text, re.IGNORECASE)
    if len(numbers) >= 2:
        checks.append(_check('numbers', 'ok', 'You include measurable results. This makes claims credible.'))
    else:
        checks.append(_check('numbers', 'warn', 'Add measurable results where they are true (for example "reduced load time by 30%"). Do not invent numbers.'))

    verb_count = sum(lower.count(verb) for verb in ACTION_VERBS)
    checks.append(
        _check('verbs', 'ok', 'Bullet points use action verbs.')
        if verb_count >= 3
        else _check('verbs', 'warn', 'Start bullet points with action verbs such as "Built", "Designed" or "Analyzed".')
    )

    if re.search(r'\b(i am|i have|my name)\b', lower):
        checks.append(_check('pronouns', 'warn', 'Avoid first-person sentences ("I am..."). Use short bullet points instead.'))

    if re.search(r'references\s+(are\s+)?available|available upon request', lower):
        checks.append(_check('references', 'warn', '"References available on request" is outdated and can be removed.'))

    if re.search(r'github\.com|linkedin\.com|portfolio', lower):
        checks.append(_check('links', 'ok', 'A GitHub, LinkedIn or portfolio link is present.'))
    else:
        checks.append(_check('links', 'warn', 'Add a GitHub, LinkedIn or portfolio link so reviewers can see your work.'))

    personal = re.search(r'date of birth|\bdob\b|marital status|religion|father.?s name|mother.?s name', lower)
    if personal and style in ('us', 'canada', 'uk'):
        checks.append(_check('personal_data', 'warn', 'Remove date of birth, marital status, religion and family details. US, Canadian and UK CVs normally leave these out.'))
    elif personal and style == 'europe':
        checks.append(_check('personal_data', 'warn', 'Keep personal details minimal. Nationality is fine; religion and family details are not needed.'))

    score_points = {'ok': 1, 'warn': 0.5, 'missing': 0}
    score = round(100 * sum(score_points[c['status']] for c in checks) / len(checks))

    return {'doc_type': 'cv', 'style': style, 'score': score, 'word_count': words, 'checks': checks}


# ---------------------------------------------------------------- SOP review

SOP_TOPICS = {
    'background': ['my background', 'undergraduate', 'bachelor', 'studied', 'during my'],
    'motivation': ['motivat', 'inspired', 'interest in', 'curious', 'why i'],
    'goals': ['career goal', 'long-term', 'short-term', 'aspire', 'future', 'goal'],
    'program_fit': ['curriculum', 'course', 'faculty', 'professor', 'laboratory', 'lab', 'research group', 'module'],
    'experience': ['project', 'internship', 'thesis', 'research', 'worked'],
}

GENERIC_PHRASES = [
    'since childhood', 'from a young age', 'passion for', 'dream of',
    'in today\'s world', 'ever since i was', 'i have always been fascinated',
]


def review_sop(text):
    """Rule-based statement-of-purpose review."""
    lower = text.lower()
    words = len(re.findall(r'\w+', text))
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', text) if s.strip()]
    checks = []

    if words < 400:
        checks.append(_check('length', 'warn', f'The SOP is short ({words} words). Most programs expect about 500 to 1,000 words. Always check the word limit.'))
    elif words > 1100:
        checks.append(_check('length', 'warn', f'The SOP is long ({words} words). Many programs limit it to 1 page or 1,000 words.'))
    else:
        checks.append(_check('length', 'ok', f'Length looks reasonable ({words} words).'))

    labels = {
        'background': 'your academic background',
        'motivation': 'why you want this field',
        'goals': 'your career goals',
        'program_fit': 'why this specific program or university fits you',
        'experience': 'concrete projects, research or work',
    }
    for topic, keywords in SOP_TOPICS.items():
        found = any(keyword in lower for keyword in keywords)
        checks.append(
            _check(topic, 'ok', f'The SOP covers {labels[topic]}.')
            if found
            else _check(topic, 'warn', f'Add a paragraph about {labels[topic]}.')
        )

    generic = [phrase for phrase in GENERIC_PHRASES if phrase in lower]
    if generic:
        checks.append(_check('generic', 'warn', 'These phrases are very common and weaken the opening: ' + ', '.join(f'"{p}"' for p in generic) + '. Start with a specific moment or project instead.'))

    starts = [s.split()[0].lower() for s in sentences if s.split()]
    if starts and starts.count('i') / len(starts) > 0.4:
        checks.append(_check('variety', 'warn', 'More than 40% of your sentences start with "I". Vary the sentence openings.'))

    long_sentences = [s for s in sentences if len(s.split()) > 40]
    if long_sentences:
        checks.append(_check('clarity', 'warn', f'{len(long_sentences)} sentence(s) are over 40 words. Split them for clarity.'))

    score_points = {'ok': 1, 'warn': 0.5, 'missing': 0}
    score = round(100 * sum(score_points[c['status']] for c in checks) / len(checks))

    return {'doc_type': 'sop', 'score': score, 'word_count': words, 'checks': checks}
