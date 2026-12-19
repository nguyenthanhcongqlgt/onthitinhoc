from datetime import timedelta
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import User
from exams.models import Exam, ExamSitting, Question, QuestionOption
from .models import ExamSession


class LiveActiveSessionsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username='admin_live',
            password='password123',
            role=User.Role.ADMIN,
            status=User.Status.ACTIVE,
            full_name='Quản trị viên',
        )
        self.teacher1 = User.objects.create_user(
            username='teacher1_live',
            password='password123',
            role=User.Role.TEACHER,
            status=User.Status.ACTIVE,
            full_name='Cô Lan',
        )
        self.teacher2 = User.objects.create_user(
            username='teacher2_live',
            password='password123',
            role=User.Role.TEACHER,
            status=User.Status.ACTIVE,
            full_name='Thầy Minh',
        )
        self.student1 = User.objects.create_user(
            username='hs01_live',
            password='password123',
            role=User.Role.STUDENT,
            status=User.Status.ACTIVE,
            full_name='Nguyễn Văn An',
            class_name='12A1',
            student_id='SBD001',
        )
        self.student2 = User.objects.create_user(
            username='hs02_live',
            password='password123',
            role=User.Role.STUDENT,
            status=User.Status.ACTIVE,
            full_name='Trần Thị Bình',
            class_name='12A2',
            student_id='SBD002',
        )

        # Exam owned by teacher1
        self.exam1 = Exam.objects.create(
            title='Đề Thi Thử Số 1',
            creator=self.teacher1,
            is_assigned=True,
            duration_minutes=50,
            is_active=True,
        )
        self.q1 = Question.objects.create(
            exam=self.exam1,
            part_type=Question.PartType.PART_I,
            content='Câu 1',
            point=Decimal('0.25'),
        )
        self.opt1 = QuestionOption.objects.create(
            question=self.q1, label='A', content='Đáp án A', is_correct=True
        )
        self.q2 = Question.objects.create(
            exam=self.exam1,
            part_type=Question.PartType.PART_II,
            branch=Question.Branch.COMMON,
            content='Câu 2',
            point=Decimal('1.00'),
        )

        # Private exam owned by teacher2 (not shared with teacher1)
        self.exam2_private = Exam.objects.create(
            title='Đề Riêng Cô Minh',
            creator=self.teacher2,
            is_assigned=True,
            duration_minutes=45,
            is_active=True,
        )
        Question.objects.create(
            exam=self.exam2_private,
            part_type=Question.PartType.PART_I,
            content='Câu riêng',
            point=Decimal('0.25'),
        )

        # Exam shared with teacher1
        self.exam3_shared = Exam.objects.create(
            title='Đề Tổ Bộ Môn',
            creator=self.teacher2,
            is_assigned=True,
            duration_minutes=60,
            is_active=True,
        )
        self.exam3_shared.shared_teachers.add(self.teacher1)

    def test_student_forbidden(self):
        self.client.force_authenticate(user=self.student1)
        res = self.client.get('/api/assessment/live-active-sessions/')
        self.assertEqual(res.status_code, 403)

    def test_teacher_visibility_and_heartbeat_progress(self):
        # Student 1 starts exam1 and autosaves draft
        self.client.force_authenticate(user=self.student1)
        start_res = self.client.post(f'/api/assessment/exams/{self.exam1.id}/start/')
        self.assertEqual(start_res.status_code, 200)
        session1_id = start_res.data['session_id']

        autosave_res = self.client.post(
            f'/api/assessment/sessions/{session1_id}/auto-save/',
            {
                'draft': {
                    'part1': {str(self.q1.id): self.opt1.id},
                    'part2': {},
                }
            },
            format='json',
        )
        self.assertEqual(autosave_res.status_code, 200)

        session1 = ExamSession.objects.get(id=session1_id)
        self.assertIsNotNone(session1.last_activity_at)

        # Student 2 is taking teacher2's private exam & teacher1's shared exam
        ExamSession.objects.create(
            student=self.student2,
            exam=self.exam2_private,
            status=ExamSession.Status.IN_PROGRESS,
            last_activity_at=timezone.now(),
        )
        ExamSession.objects.create(
            student=self.student2,
            exam=self.exam3_shared,
            status=ExamSession.Status.IN_PROGRESS,
            last_activity_at=timezone.now() - timedelta(seconds=90),
        )

        # Teacher 1 sees exam1 + exam3_shared, NOT exam2_private
        self.client.force_authenticate(user=self.teacher1)
        res = self.client.get('/api/assessment/live-active-sessions/')
        self.assertEqual(res.status_code, 200)
        data = res.data
        self.assertEqual(data['total_active_students'], 2)
        self.assertEqual(data['total_active_sessions'], 2)
        self.assertEqual(data['active_exams_count'], 2)

        by_exam = {item['exam_id']: item for item in data['sessions']}
        self.assertIn(self.exam1.id, by_exam)
        self.assertIn(self.exam3_shared.id, by_exam)
        self.assertNotIn(self.exam2_private.id, by_exam)

        s1_payload = by_exam[self.exam1.id]
        self.assertEqual(s1_payload['full_name'], 'Nguyễn Văn An')
        self.assertEqual(s1_payload['class_name'], '12A1')
        self.assertEqual(s1_payload['answered_count'], 1)
        self.assertEqual(s1_payload['total_questions'], 2)
        self.assertEqual(s1_payload['progress_percentage'], 50.0)
        self.assertEqual(s1_payload['connection_state'], 'ONLINE')

        s2_shared_payload = by_exam[self.exam3_shared.id]
        self.assertEqual(s2_shared_payload['connection_state'], 'IDLE')

        # Admin sees all 3 sessions across 2 distinct students
        self.client.force_authenticate(user=self.admin)
        admin_res = self.client.get('/api/assessment/live-active-sessions/')
        self.assertEqual(admin_res.status_code, 200)
        self.assertEqual(admin_res.data['total_active_students'], 2)
        self.assertEqual(admin_res.data['total_active_sessions'], 3)

    def test_excludes_stale_zombie_and_finished_sessions(self):
        now = timezone.now()
        # Zombie session: started 3 hours ago on a 50-min exam, no activity for 2 hours
        zombie = ExamSession.objects.create(
            student=self.student1,
            exam=self.exam1,
            status=ExamSession.Status.IN_PROGRESS,
            last_activity_at=now - timedelta(hours=2),
        )
        ExamSession.objects.filter(id=zombie.id).update(start_time=now - timedelta(hours=3))

        # Submitted session
        ExamSession.objects.create(
            student=self.student2,
            exam=self.exam1,
            status=ExamSession.Status.SUBMITTED,
            submit_time=now,
        )

        self.client.force_authenticate(user=self.teacher1)
        res = self.client.get('/api/assessment/live-active-sessions/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['total_active_students'], 0)
        self.assertEqual(res.data['stale_hidden_count'], 1)

    def test_teacher_sees_sitting_creator_exam(self):
        sitting = ExamSitting.objects.create(
            name='Ca thi chung',
            creator=self.teacher1,
        )
        sitting.exams.add(self.exam2_private)
        ExamSession.objects.create(
            student=self.student1,
            exam=self.exam2_private,
            status=ExamSession.Status.IN_PROGRESS,
            last_activity_at=timezone.now(),
        )

        self.client.force_authenticate(user=self.teacher1)
        res = self.client.get('/api/assessment/live-active-sessions/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['total_active_students'], 1)
        self.assertEqual(res.data['sessions'][0]['exam_title'], 'Đề Riêng Cô Minh')

    def test_heartbeat_only_preserves_draft_and_has_sitting_flag(self):
        self.client.force_authenticate(user=self.student1)
        start_res = self.client.post(f'/api/assessment/exams/{self.exam1.id}/start/')
        self.assertEqual(start_res.status_code, 200)
        self.assertFalse(start_res.data['has_sitting'])
        session_id = start_res.data['session_id']

        draft_payload = {'part1': {str(self.q1.id): self.opt1.id}, 'part2': {}}
        save_res = self.client.post(
            f'/api/assessment/sessions/{session_id}/auto-save/',
            {'draft': draft_payload},
            format='json',
        )
        self.assertEqual(save_res.status_code, 200)

        hb_res = self.client.post(
            f'/api/assessment/sessions/{session_id}/auto-save/',
            {'heartbeat_only': True},
            format='json',
        )
        self.assertEqual(hb_res.status_code, 200)

        session = ExamSession.objects.get(id=session_id)
        self.assertEqual(session.draft_answers, draft_payload)

    def test_dashboard_counts_and_optimized_lists(self):
        ExamSession.objects.create(
            student=self.student1,
            exam=self.exam1,
            status=ExamSession.Status.SUBMITTED,
            draft_answers={'part1': {str(self.q1.id): self.opt1.id}},
        )

        # Student forbidden on dashboard-counts
        self.client.force_authenticate(user=self.student1)
        self.assertEqual(self.client.get('/api/assessment/dashboard-counts/').status_code, 403)

        # Teacher counts & deferred session list + annotated exam list + live proctor
        self.client.force_authenticate(user=self.teacher1)
        counts_res = self.client.get('/api/assessment/dashboard-counts/')
        self.assertEqual(counts_res.status_code, 200)
        self.assertEqual(counts_res.data['exams'], 2)  # exam1 + exam3_shared
        self.assertEqual(counts_res.data['sessions'], 1)

        sess_res = self.client.get('/api/assessment/sessions/')
        self.assertEqual(sess_res.status_code, 200)
        self.assertEqual(len(sess_res.data), 1)
        self.assertEqual(sess_res.data[0]['exam_title'], 'Đề Thi Thử Số 1')

        exams_res = self.client.get('/api/exams/')
        self.assertEqual(exams_res.status_code, 200)
        e1 = next(e for e in exams_res.data if e['id'] == self.exam1.id)
        self.assertEqual(e1['questions_count']['total'], 2)
        self.assertEqual(e1['questions_count']['part1'], 1)

        proctor_res = self.client.get(f'/api/assessment/exams/{self.exam1.id}/live-proctor/')
        self.assertEqual(proctor_res.status_code, 200)
        self.assertEqual(proctor_res.data['submitted_count'], 1)
