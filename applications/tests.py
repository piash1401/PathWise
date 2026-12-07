from datetime import date

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from opportunities.models import Opportunity


def client_for(user):
    client = APIClient()
    token, _ = Token.objects.get_or_create(user=user)
    client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
    return client


class ApplicationTests(TestCase):

    def setUp(self):
        self.alice = User.objects.create_user('a@e.com', 'a@e.com', 'pw-Str0ng-123')
        self.bob = User.objects.create_user('b@e.com', 'b@e.com', 'pw-Str0ng-123')
        self.opp = Opportunity.objects.create(
            opportunity_type='program', title='MSc CS', institution='Uni', country='Germany',
            eligibility_criteria='x', source_url='https://example.com', verified_on=date(2026, 11, 1),
            deadline=date(2027, 1, 15),
        )
        self.alice_client = client_for(self.alice)

    def test_create_builds_country_checklist(self):
        response = self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        keys = [item['key'] for item in response.data['checklist']]
        self.assertIn('passport', keys)
        self.assertIn('blocked_account', keys)   # Germany-specific
        self.assertEqual(response.data['effective_deadline'], date(2027, 1, 15))
        self.assertEqual(response.data['checklist_progress']['done'], 0)

    def test_duplicate_is_rejected(self):
        self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json')
        again = self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json')
        self.assertEqual(again.status_code, 400)

    def test_update_status_checklist_and_deadline(self):
        created = self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json').data
        checklist = created['checklist']
        checklist[0]['done'] = True
        response = self.alice_client.patch(f'/api/applications/{created["id"]}/', {
            'status': 'applied', 'checklist': checklist, 'deadline_override': '2027-01-10', 'notes': 'Sent',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data['status'], 'applied')
        self.assertEqual(response.data['checklist_progress']['done'], 1)
        self.assertEqual(response.data['effective_deadline'], date(2027, 1, 10))

    def test_invalid_status_and_checklist_are_rejected(self):
        created = self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json').data
        url = f'/api/applications/{created["id"]}/'
        self.assertEqual(self.alice_client.patch(url, {'status': 'banana'}, format='json').status_code, 400)
        self.assertEqual(self.alice_client.patch(url, {'checklist': 'oops'}, format='json').status_code, 400)
        self.assertEqual(self.alice_client.patch(url, {'checklist': [{'key': '', 'label': 'x'}]}, format='json').status_code, 400)

    def test_students_cannot_touch_each_others_applications(self):
        created = self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json').data
        bob_client = client_for(self.bob)
        url = f'/api/applications/{created["id"]}/'
        self.assertEqual(bob_client.get(url).status_code, 404)
        self.assertEqual(bob_client.patch(url, {'status': 'offer'}, format='json').status_code, 404)
        self.assertEqual(bob_client.delete(url).status_code, 404)
        self.assertEqual(len(bob_client.get('/api/applications/').data), 0)

    def test_delete_and_login_required(self):
        created = self.alice_client.post('/api/applications/', {'opportunity': self.opp.id}, format='json').data
        self.assertEqual(self.alice_client.delete(f'/api/applications/{created["id"]}/').status_code, 204)
        self.assertEqual(APIClient().get('/api/applications/').status_code, 401)
