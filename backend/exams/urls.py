from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ExamViewSet,
    QuestionViewSet,
    VerifyAccessCodeView,
    QuickJoinExamView,
    ImportDocxExamView,
    DownloadDocxTemplateView,
    UploadExamImageView,
    AISettingsView,
    AIToggleTeacherAccessView,
    AITestConnectionView,
    AISolveExamView,
    ExamAnalyticsView,
    ExamPreviewView,
    QuestionFeedbackViewSet,
    ExamSittingViewSet,
    ExamFolderViewSet,
    RemindStudentsView,
    ExportExamExcelView,
    HsgExamReportView,
    ExportHsgExcelView,
    ReleaseExamResultsView,
    ExamAwardConfigView,
)
from .matrix_views import MatrixValidationView, GenerateExamFromMatrixView

router = DefaultRouter()
router.register(r'folders', ExamFolderViewSet, basename='folder')
router.register(r'exams', ExamViewSet, basename='exam')
router.register(r'questions', QuestionViewSet, basename='question')
router.register(r'feedbacks', QuestionFeedbackViewSet, basename='feedback')
router.register(r'sittings', ExamSittingViewSet, basename='sitting')

urlpatterns = [
    path('exams/import-docx/', ImportDocxExamView.as_view(), name='import_docx_exam'),
    path('exams/upload-image/', UploadExamImageView.as_view(), name='upload_exam_image'),
    path('exams/template-docx/', DownloadDocxTemplateView.as_view(), name='download_docx_template'),
    path('exams/ai-settings/', AISettingsView.as_view(), name='ai_settings'),
    path('exams/ai-settings/toggle-teacher-access/', AIToggleTeacherAccessView.as_view(), name='ai_toggle_teacher_access'),
    path('exams/ai-test-connection/', AITestConnectionView.as_view(), name='ai_test_connection'),
    path('exams/ai-solve/', AISolveExamView.as_view(), name='ai_solve_exam'),
    path('exams/<int:exam_id>/analytics/', ExamAnalyticsView.as_view(), name='exam_analytics'),
    path('exams/<int:exam_id>/preview/', ExamPreviewView.as_view(), name='exam_preview'),
    path('exams/<int:exam_id>/verify-code/', VerifyAccessCodeView.as_view(), name='verify_access_code'),
    path('exams/<int:exam_id>/remind-students/', RemindStudentsView.as_view(), name='remind_students'),
    path('exams/<int:exam_id>/export-excel/', ExportExamExcelView.as_view(), name='export_exam_excel'),
    path('exams/<int:exam_id>/hsg-report/', HsgExamReportView.as_view(), name='hsg_exam_report'),
    path('exams/<int:exam_id>/export-hsg-excel/', ExportHsgExcelView.as_view(), name='export_hsg_excel'),
    path('exams/<int:exam_id>/release-results/', ReleaseExamResultsView.as_view(), name='release_exam_results'),
    path('exams/<int:exam_id>/award-config/', ExamAwardConfigView.as_view(), name='exam_award_config'),
    path('exams/quick-join/', QuickJoinExamView.as_view(), name='quick_join_exam'),
    path('exams/matrix-validate/', MatrixValidationView.as_view(), name='matrix_validate'),
    path('exams/matrix-generate/', GenerateExamFromMatrixView.as_view(), name='matrix_generate'),
    path('', include(router.urls)),
]
