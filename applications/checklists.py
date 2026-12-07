"""
Required-documents checklists.

These are GENERAL checklists. Every program can ask for more or less, so the
dashboard tells the student to confirm the list on the program's official page.
"""

COMMON = [
    ('passport', 'Valid passport (check it stays valid for the whole study period)'),
    ('transcripts', 'Official academic transcripts'),
    ('degree_certificate', 'Degree certificate or provisional certificate'),
    ('cv', 'Updated CV in the destination style'),
    ('sop', 'Statement of purpose / motivation letter'),
    ('recommendations', 'Recommendation letters (usually 2)'),
    ('english_test', 'English test result (IELTS, TOEFL or PTE) or a medium-of-instruction letter'),
    ('photos', 'Passport-size photos'),
]

BY_COUNTRY = {
    'Germany': [
        ('application_portal', 'Apply through the university portal or uni-assist, as the program requires'),
        ('certified_copies', 'Certified (and where needed translated) copies of documents'),
        ('blocked_account', 'Blocked account confirmation for the visa'),
        ('health_insurance', 'Health insurance confirmation'),
        ('visa_appointment', 'German embassy visa appointment'),
    ],
    'UK': [
        ('cas', 'Confirmation of Acceptance for Studies (CAS) number'),
        ('maintenance_funds', 'Bank statements showing maintenance funds for 28 days'),
        ('atas', 'ATAS certificate, if your subject requires it'),
        ('tb_test', 'Tuberculosis test certificate, if required for your country'),
        ('visa_application', 'Student visa application and Immigration Health Surcharge'),
    ],
    'Canada': [
        ('acceptance_letter', 'Letter of acceptance from the institution'),
        ('attestation', 'Provincial/territorial attestation letter, unless your program is exempt'),
        ('proof_of_funds', 'Proof of funds (living costs, tuition and travel)'),
        ('study_plan', 'Study plan / letter of explanation'),
        ('study_permit', 'Study permit application with biometrics'),
    ],
    'USA': [
        ('gre_gmat', 'GRE or GMAT score, if the program requires it'),
        ('financial_documents', 'Financial documents and bank statements for the I-20'),
        ('i20', 'Form I-20 from the university'),
        ('sevis_fee', 'SEVIS I-901 fee receipt'),
        ('ds160', 'DS-160 form and visa interview booking'),
    ],
}


def build_checklist(country):
    """Return a fresh checklist: [{"key", "label", "done"}]."""
    items = COMMON + BY_COUNTRY.get(country, [])
    return [{'key': key, 'label': label, 'done': False} for key, label in items]
