export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type UserStatus = 'PENDING' | 'ACTIVE' | 'REJECTED';

// QUESTION BANK TYPES
export interface BankQuestionOption {
  id?: number;
  label: string;
  content: string;
  code_snippet?: string;
  is_correct: boolean;
  order_index?: number;
  explanation?: string;
}

export interface BankQuestion {
  id?: number;
  category?: number | null;
  category_name?: string;
  part_type: PartType;
  branch: Branch;
  content: string;
  code_snippet?: string;
  code_language?: string;
  competency_category: string;
  difficulty_level: Difficulty;
  explanation?: string;
  options: BankQuestionOption[];
  created_by_name?: string;
  created_at?: string;
}

export interface QuestionCategory {
  id: number;
  name: string;
  description?: string;
  parent?: number | null;
  created_by_name?: string;
  created_at?: string;
  question_count?: number;
}


export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  phone_number?: string;
  province?: string;
  school: string;
  class_name?: string;
  student_id?: string;
  is_two_factor_enabled?: boolean;
  created_at: string;
}

export interface ProvinceItem {
  code: string;
  name: string;
  short_name: string;
  province_type: string;
  merged_from: string[];
  schools_count: number;
}

export interface SchoolItem {
  id: number;
  code: string;
  moet_code: string;
  name: string;
  old_name: string;
  school_type: 'CHUYEN' | 'THPT' | 'GDTX' | string;
  school_type_display: string;
  old_province: string;
  district: string;
  address: string;
  province_code: string;
  province_name: string;
}

export type AccessType = 'PUBLIC' | 'PROTECTED' | 'ASSIGNED';
export type ExamScope = 'SCHOOL' | 'CLASS' | 'INTER_SCHOOL';
export type PartType = 'PART_I' | 'PART_II';
export type Branch = 'COMMON' | 'CS' | 'ICT';
export type BranchMode = 'SINGLE' | 'BOTH';
export type Difficulty = 'NB' | 'TH' | 'VD' | 'VDC';

export interface AwardConfig {
  pct_first: number;
  pct_second: number;
  pct_third: number;
  pct_honorable: number;
  min_score: number;
}

export interface AwardSummary {
  total_candidates: number;
  total_awards: number;
  total_award_pct_config: number;
  total_award_pct_actual: number;
  quotas: {
    first: number;
    second: number;
    third: number;
    honorable: number;
  };
  counts: {
    first: number;
    second: number;
    third: number;
    honorable: number;
  };
}

export interface SchoolMedalTallyItem {
  school_name: string;
  student_count: number;
  avg_score: number;
  highest_score: number;
  first_count: number;
  second_count: number;
  third_count: number;
  honorable_count: number;
  total_awards: number;
  award_rate: number;
}

export interface SchoolComparisonItem {
  school_name: string;
  total_submissions: number;
  average_score: number;
  part1_avg: number;
  part2_avg: number;
  median_score: number;
  highest_score: number;
  lowest_score: number;
  pass_rate: number;
  first_count: number;
  second_count: number;
  third_count: number;
  honorable_count: number;
  total_awards: number;
  team_rank: number;
}

export interface ThptDistributionBin {
  range: string;
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface ThptBranchStat {
  count: number;
  avg_total: number;
  avg_part2: number;
  highest_score: number;
  pass_rate: number;
}

export interface ThptAnalyticsData {
  max_scale: number;
  step_05: number;
  step_025: number;
  fine_distribution_05: ThptDistributionBin[];
  fine_distribution_025: ThptDistributionBin[];
  median_score: number;
  std_dev: number;
  mode_range: string;
  failing_threshold: number;
  failing_count: number;
  failing_rate: number;
  failing_students: Array<{
    student_id: number;
    student_name: string;
    student_school: string;
    student_class: string;
    total_score: number;
  }>;
  pass_count: number;
  pass_rate: number;
  kha_count: number;
  kha_rate: number;
  gioi_count: number;
  gioi_rate: number;
  high_9_count: number;
  high_9_rate: number;
  perfect_count: number;
  branch_comparison: {
    CS: ThptBranchStat;
    ICT: ThptBranchStat;
    BOTH: ThptBranchStat;
  };
  difficulty_breakdown: Array<{
    level: string;
    label: string;
    question_count: number;
    avg_correct_rate: number;
  }>;
  competency_breakdown: Array<{
    category: string;
    label: string;
    question_count: number;
    avg_correct_rate: number;
  }>;
}

export interface ExamLobbyData {
  server_time: string;
  is_open_now: boolean;
  seconds_until_open: number;
  existing_in_progress_session_id: number | null;
  completed_attempts: number;
  max_attempts: number;
  sitting?: {
    id: number;
    name: string;
    room_code: string;
  } | null;
  exam: {
    id: number;
    title: string;
    description: string;
    exam_type: 'HSG' | 'TN_THPT' | string;
    exam_scope: ExamScope;
    duration_minutes: number;
    branch_mode: BranchMode;
    max_tab_violations: number;
    allow_run_code: boolean;
    assigned_start_time: string | null;
    assigned_end_time: string | null;
    result_release_at: string | null;
    total_points: number;
    part1_total_points: number;
    part2_total_points: number;
    questions_count: {
      part1: number;
      part2_common: number;
      part2_cs: number;
      part2_ict: number;
    };
  };
  student: {
    id: number;
    username: string;
    full_name: string;
    school: string;
    province: string;
    class_name: string;
    student_id: string;
  };
}

export interface ProctorActionLogItem {
  id: number;
  action_type: string;
  actor_name: string;
  student_name: string;
  student_school: string;
  details: string;
  created_at: string;
}

export interface QuestionOptionMasked {
  id: number;
  display_label: string;
  content: string;
  code_snippet?: string;
  is_correct?: boolean;
  explanation?: string;
}

export interface QuestionMasked {
  id: number;
  display_number: number;
  part_type: PartType;
  branch: Branch;
  point?: number;
  content: string;
  code_snippet?: string;
  code_language: string;
  competency_category: string;
  difficulty_level: Difficulty;
  explanation?: string;
  options: QuestionOptionMasked[];
}

export interface ExamFolder {
  id: number;
  name: string;
  description?: string;
  parent: number | null;
  parent_name?: string;
  creator: number | null;
  creator_name?: string;
  is_shared: boolean;
  color: string;
  icon: string;
  order_index: number;
  exam_count: number;
  children_count?: number;
  full_path?: string;
  path_display?: string;
  is_owner?: boolean;
  children?: ExamFolder[];
  created_at?: string;
  updated_at?: string;
}

export interface ExamInfo {
  id: number;
  title: string;
  description: string;
  folder?: number | null;
  folder_name?: string;
  folder_path?: string;
  folder_color?: string;
  exam_type?: 'HSG' | 'TN_THPT';
  exam_type_display?: string;
  is_owner?: boolean;
  is_shared?: boolean;
  is_shared_with_all_teachers?: boolean;
  shared_teachers_count?: number;
  duration_minutes: number;
  max_tab_violations: number;
  shuffle_questions?: boolean;
  shuffle_options?: boolean;
  part1_total_points?: number;
  part2_total_points?: number;
  total_points?: number;
  part1_point_per_question: number;
  part2_matrix_rules: Record<string, number>;
  matrix_preset?: string;
  branch_mode?: BranchMode;
  questions_count?: {
    total: number;
    part1: number;
    part2_cs: number;
    part2_ict: number;
  };
  access_type?: AccessType;
  access_code?: string;
  exam_scope?: ExamScope;
  participating_schools?: string[];
  assigned_classrooms?: number[];
  is_assigned?: boolean;
  assigned_classes?: string;
  assigned_start_time?: string | null;
  assigned_end_time?: string | null;
  result_release_at?: string | null;
  are_results_released?: boolean;
  award_config?: AwardConfig;
  max_attempts?: number;
  allow_run_code?: boolean;
  show_score_after_test?: boolean;
  show_explanation_after_test?: boolean;
  creator_name?: string;
  creator_school?: string;
  created_at?: string;
  questions?: any[];
}

export interface ExamSitting {
  id: number;
  name: string;
  description: string;
  room_code: string;
  password?: string;
  creator: number;
  creator_name: string;
  creator_school?: string;
  can_control?: boolean;
  sitting_scope?: ExamScope;
  participating_schools?: string[];
  participating_teachers?: number[];
  assigned_classes: string;
  start_time: string | null;
  end_time: string | null;
  result_release_at?: string | null;
  max_attempts: number;
  allow_run_code: boolean;
  distribution_mode: 'RANDOM' | 'ROUND_ROBIN' | 'MANUAL';
  is_active: boolean;
  show_score_after_test: boolean;
  show_explanation_after_test: boolean;
  are_results_released?: boolean;
  exams_count: number;
  exams_detail: {
    id: number;
    title: string;
    questions_count: number;
    duration_minutes: number;
    exam_type?: string;
    total_points?: number;
  }[];
  total_students: number;
  created_at: string;
  updated_at: string;
}

export interface SittingResultItem {
  student_id: number;
  student_name: string;
  student_school: string;
  student_class: string;
  student_id_code: string;
  exam_id: number;
  exam_title: string;
  session_id: number | null;
  selected_branch: string;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'LOCKED_VIOLATION' | 'NOT_STARTED' | string;
  is_locked: boolean;
  lock_reason: string;
  extra_time_minutes: number;
  remaining_seconds: number | null;
  answered_count: number;
  total_questions: number;
  progress_percentage: number;
  total_score: number | null;
  part1_score: number | null;
  part2_score: number | null;
  start_time: string | null;
  submit_time: string | null;
  duration_spent_seconds: number | null;
  duration_spent_display: string;
  submission_type: string;
  submission_type_display: string;
  violation_count: number;
  rank_overall: number | null;
  rank_in_school: number | null;
  award_code: 'FIRST' | 'SECOND' | 'THIRD' | 'HONORABLE' | 'NONE' | string;
  award_label: string;
}

export interface SittingExamBreakdownItem {
  exam_id: number;
  exam_title: string;
  total_assigned: number;
  submitted: number;
  in_progress: number;
  locked: number;
  average_score: number | null;
  highest_score: number | null;
  lowest_score: number | null;
}

export interface SittingResultsSummary {
  sitting_id: number;
  sitting_name: string;
  room_code: string;
  can_control: boolean;
  results_released: boolean;
  result_release_at: string | null;
  total_assigned: number;
  total_submitted: number;
  total_in_progress: number;
  total_locked: number;
  total_not_started: number;
  average_score: number | null;
  highest_score: number | null;
  lowest_score: number | null;
  available_schools: string[];
  available_classes: string[];
  award_config: AwardConfig;
  award_summary: AwardSummary;
  school_medal_tally: SchoolMedalTallyItem[];
  exams_breakdown: SittingExamBreakdownItem[];
}

export interface SittingAssignment {
  id: number;
  sitting: number;
  student: number;
  student_name: string;
  student_class: string;
  student_id_code: string;
  exam: number;
  exam_title: string;
  assigned_at: string;
}

export interface ExamStartPayload {
  session_id: number;
  is_preview?: boolean;
  start_time: string;
  server_time?: string;
  extra_time_minutes?: number;
  selected_branch: 'NONE' | 'CS' | 'ICT' | 'BOTH';
  violation_count: number;

  max_tab_violations: number;
  has_sitting?: boolean;
  data: {
    exam: ExamInfo;
    part1_questions: QuestionMasked[];
    part2_common_questions?: QuestionMasked[];
    part2_branches: {
      CS: QuestionMasked[];
      ICT: QuestionMasked[];
    };
  };
}

export interface CompetencyScore {
  earned: number;
  max: number;
  percentage: number;
}

export interface ViolationLog {
  id: number;
  violation_type: string;
  violation_type_display: string;
  violation_number: number;
  timestamp: string;
  details?: string;
}

export interface Part1OptionDetail {
  id: number;
  label: string;
  content: string;
  code_snippet?: string;
  is_correct: boolean | null;
  explanation?: string | null;
}

export interface Part2SubitemDetail {
  id: number;
  label: string;
  content: string;
  code_snippet?: string | null;
  student_choice: boolean | null;
  correct_answer: boolean | null;
  is_correct: boolean | null;
  explanation?: string | null;
}

export interface StudentAnswerDetail {
  id: number;
  question: number;
  question_order_index?: number;
  question_content: string;
  question_code_snippet?: string;
  question_code_language?: string;
  question_part: PartType;
  question_branch: Branch;
  question_point?: number;
  question_explanation?: string;
  selected_option?: number;
  selected_option_label?: string;
  part1_options?: Part1OptionDetail[];
  part2_answers: Record<string, boolean>;
  part2_details?: Part2SubitemDetail[];
  is_correct: boolean;
  correct_subitems_count: number;
  score_awarded: number;
}

export interface BranchScoreDetail {
  part2_score: number;
  total_score: number;
  correct_subitems: number;
}

export interface BranchBreakdown {
  part1_score: number;
  common_score: number;
  cs_only_score: number;
  ict_only_score: number;
  cs: BranchScoreDetail;
  ict: BranchScoreDetail;
  best_branch: 'CS' | 'ICT' | 'NONE';
}

export type Part2BranchStatus = 'ATTEMPTED' | 'SKIPPED' | 'NOT_SELECTED' | 'NO_QUESTIONS';

export interface Part2SectionSummaryItem {
  total_questions: number;
  answered_questions: number;
  full_correct_questions: number;
  correct_subitems: number;
  total_subitems: number;
  score: number;
  max_score: number;
  status?: Part2BranchStatus;
}

export interface SessionSectionSummary {
  is_both_mode: boolean;
  selected_branch: 'NONE' | 'CS' | 'ICT' | 'BOTH';
  part1: {
    total_questions: number;
    answered_questions: number;
    correct_questions: number;
    score: number;
    max_score: number;
  };
  part2_common: Part2SectionSummaryItem;
  part2_cs: Part2SectionSummaryItem;
  part2_ict: Part2SectionSummaryItem;
  conclusion: {
    effective_branch: 'CS' | 'ICT' | 'NONE';
    part1_score: number;
    common_score: number;
    branch_score: number;
    part2_score: number;
    total_score: number;
    max_total_score: number;
    formula_text: string;
  };
}

export type SubmissionType = '' | 'MANUAL' | 'AUTO_TIMEOUT' | 'FORCE_TEACHER' | 'AUTO_VIOLATION';

export interface ExamSessionDetail {
  id: number;
  student: number;
  student_name: string;
  student_class: string;
  student_school?: string;
  result_release_at?: string | null;
  exam: number;
  exam_title: string;
  exam_branch_mode?: 'SINGLE' | 'BOTH';
  exam_total_points?: number;
  exam_part1_total_points?: number;
  exam_part2_total_points?: number;
  selected_branch: 'NONE' | 'CS' | 'ICT' | 'BOTH';
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'LOCKED_VIOLATION' | 'CANCELLED';
  status_display: string;
  submission_type?: SubmissionType;
  submission_type_display?: string;
  start_time: string;
  submit_time?: string;
  extra_time_minutes?: number;
  duration_spent_seconds?: number;
  total_score: number;
  part1_score: number;
  part2_score: number;
  part1_correct_count: number;
  part2_correct_subitems_count: number;
  violation_count: number;
  is_locked: boolean;
  lock_reason?: string;
  competency_scores: Record<string, CompetencyScore>;
  branch_breakdown?: BranchBreakdown | null;
  section_summary?: SessionSectionSummary | null;
  answers?: StudentAnswerDetail[];
  violations?: ViolationLog[];
  show_score_after_test?: boolean;
  show_explanation_after_test?: boolean;
}

export type FeedbackType = 'WRONG_KEY' | 'WRONG_CONTENT' | 'TYPO' | 'OTHER';
export type FeedbackStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface QuestionFeedback {
  id: number;
  student: number;
  student_name: string;
  student_class: string;
  student_school?: string;
  result_release_at?: string | null;
  exam: number;
  exam_title: string;
  question: number;
  question_content: string;
  question_order_index: number;
  question_part: string;
  question_branch: string;
  session_id?: number | null;
  feedback_type: FeedbackType;
  feedback_type_display: string;
  student_note: string;
  suggested_option?: string;
  status: FeedbackStatus;
  status_display: string;
  teacher_reply?: string;
  reviewed_by?: number | null;
  reviewer_name?: string;
  created_at: string;
  updated_at: string;
}

export interface SystemStats {
  total_students: number;
  total_teachers: number;
  pending_teachers: number;
  total_exams: number;
  active_exams: number;
  total_questions: number;
  total_completed_sessions: number;
  average_score: number;
  classes_distribution: Array<{ class_name: string; count: number }>;
}

export interface ProctorCandidate {
  session_id: number;
  student_id: number;
  username: string;
  full_name: string;
  class_name: string;
  school_id: string;
  school?: string;
  province?: string;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'LOCKED_VIOLATION' | 'CANCELLED';
  status_display: string;
  submission_type?: SubmissionType;
  submission_type_display?: string;
  is_locked: boolean;
  lock_reason: string;
  violation_count: number;
  max_violations: number;
  extra_time_minutes: number;
  allowed_minutes?: number;
  start_time: string;
  submit_time?: string | null;
  elapsed_seconds?: number | null;
  remaining_seconds?: number;
  total_score?: number | null;
  answered_count: number;
  total_questions: number;
  progress_percentage: number;
  selected_branch: string;
}

export interface LiveProctorData {
  exam_id: number;
  exam_title: string;
  duration_minutes: number;
  server_now?: string;
  can_control?: boolean;
  available_schools?: string[];
  available_classes?: string[];
  schools_summary?: Array<{
    school: string;
    total: number;
    in_progress: number;
    submitted: number;
    locked: number;
  }>;
  proctor_logs?: ProctorActionLogItem[];
  total_candidates: number;
  in_progress_count: number;
  submitted_count: number;
  locked_count: number;
  candidates: ProctorCandidate[];
}

export interface LiveActiveExamSummary {
  exam_id: number;
  exam_title: string;
  exam_type: 'HSG' | 'TN_THPT' | string;
  duration_minutes: number;
  active_count: number;
}

export interface LiveActiveSessionItem {
  session_id: number;
  student_id: number;
  username: string;
  full_name: string;
  class_name: string;
  school_id: string;
  exam_id: number;
  exam_title: string;
  exam_type: 'HSG' | 'TN_THPT' | string;
  duration_minutes: number;
  allowed_minutes: number;
  extra_time_minutes: number;
  selected_branch: string;
  start_time: string;
  last_activity_at?: string | null;
  seconds_since_activity?: number | null;
  elapsed_seconds?: number | null;
  remaining_seconds: number;
  connection_state: 'ONLINE' | 'IDLE' | 'OVERTIME';
  answered_count: number;
  total_questions: number;
  progress_percentage: number;
  violation_count: number;
  max_violations: number;
}

export interface LiveActiveSessionsData {
  server_now: string;
  total_active_students: number;
  total_active_sessions: number;
  active_exams_count: number;
  stale_hidden_count: number;
  exams_summary: LiveActiveExamSummary[];
  sessions: LiveActiveSessionItem[];
}

export interface TeacherDashboardCounts {
  exams: number;
  sittings: number;
  sessions: number;
  bank_questions: number;
  classrooms: number;
  feedbacks: number;
  pending_feedbacks: number;
  users: number;
  teachers: number;
}

export interface QuestionAnalyticsItem {
  question_id: number;
  part_type: PartType;
  branch: Branch;
  order_index: number;
  content_snippet: string;
  facility_index: number;
  difficulty_label: string;
  discrimination_index: number;
  competency_category: string;
}

export interface ExamAnalyticsData {
  exam_id: number;
  exam_title: string;
  exam_type?: 'HSG' | 'TN_THPT' | string;
  exam_scope?: ExamScope;
  can_control?: boolean;
  results_released?: boolean;
  result_release_at?: string | null;
  award_config?: AwardConfig;
  include_student_question_details?: boolean;
  total_submissions: number;
  average_score: number;
  highest_score: number;
  lowest_score: number;
  max_scale: number;
  score_distribution: Array<{ range: string; count: number; min: number; max: number }>;
  questions_analysis: QuestionAnalyticsItem[];
  branch_stats: {
    CS: number;
    ICT: number;
  };
  submission_rate: SubmissionRate;
  per_student_scores: PerStudentScore[];
  per_question_breakdown: QuestionBreakdown[];
  available_schools?: string[];
  selected_school?: string;
  available_classes: string[];
  selected_class: string;
  class_student_results: any[];
  classes_comparison: ClassComparisonItem[];
  schools_comparison?: SchoolComparisonItem[];
  thpt_analytics?: ThptAnalyticsData | null;
}

export interface SubmissionRate {
  submitted: number;
  total_assigned: number;
  percentage: number;
}

export interface PerStudentScore {
  session_id?: number | null;
  student_id: number;
  student_code?: string;
  student_name: string;
  student_school?: string;
  student_class: string;
  rank_overall?: number | null;
  rank_in_school?: number | null;
  award_code?: 'FIRST' | 'SECOND' | 'THIRD' | 'HONORABLE' | 'NONE' | string;
  award_label?: string;
  total_score: number | null;
  cs_total_score?: number | null;
  ict_total_score?: number | null;
  section_summary?: SessionSectionSummary | null;
  percentage: number | null;
  attempts_count: number;
  status: string;
  start_time?: string | null;
  submit_time: string | null;
  duration_spent_seconds?: number | null;
  duration_spent_display?: string | null;
  submission_type?: SubmissionType;
  submission_type_display?: string;
  violation_count: number;
  grade_classification: string | null;
  grade_classification_display: string;
}

export interface QuestionStudentSubitem {
  label: string;
  chosen: string;
  expected: string;
  is_correct: boolean | null;
}

export interface QuestionStudentDetail {
  session_id: number;
  student_id: number;
  student_name: string;
  student_class: string;
  status: 'CORRECT' | 'WRONG' | 'PARTIAL' | 'SKIPPED';
  chosen_label?: string;
  is_branch_skipped?: boolean;
  correct_subitems_count?: number;
  total_subitems?: number;
  score_awarded?: number;
  correct_items?: string[];
  wrong_items?: string[];
  unanswered_items?: string[];
  subitems?: QuestionStudentSubitem[];
}

export interface QuestionBreakdownOption {
  id: number;
  label: string;
  content: string;
  code_snippet?: string;
  is_correct: boolean;
  explanation?: string;
  // Part I stats
  selected_count?: number;
  selected_percentage?: number;
  // Part II stats
  true_count?: number;
  false_count?: number;
  correct_count?: number;
  wrong_count?: number;
  unanswered_count?: number;
  correct_percentage?: number;
}

export interface QuestionBreakdown {
  question_id: number;
  order_index: number;
  part_type: string;
  branch: string;
  content_snippet: string;
  full_content?: string;
  content?: string;
  code_snippet?: string;
  code_language?: string;
  explanation?: string;
  has_image?: boolean;
  has_code?: boolean;
  options?: QuestionBreakdownOption[];
  active_students_count?: number;
  total_attempts: number;
  correct_count: number;
  wrong_count: number;
  partial_count: number;
  skipped_count: number;
  correct_percentage: number;
  wrong_percentage: number;
  partial_percentage: number;
  skipped_percentage: number;
  correct_answer?: string | null;
  subitem_keys?: Array<{ label: string; key: string }>;
  student_details?: QuestionStudentDetail[];
}

export interface ClassComparisonItem {
  class_name: string;
  total_submissions: number;
  average_score: number;
  highest_score: number;
  lowest_score: number;
  excellent_count: number;
  good_count: number;
  average_count: number;
  below_average_count: number;
  pass_rate: number;
}

export interface NotStartedStudent {
  student_id: number;
  full_name: string;
  class_name: string;
  school?: string;
  username: string;
}

export interface RemindStudentsResponse {
  exam_id: number;
  exam_title: string;
  total_assigned: number;
  total_not_started: number;
  not_started_students: NotStartedStudent[];
  message: string;
}

export interface StudentAnalyticsData {
  total_exams_taken: number;
  average_score: number;
  highest_score: number;
  score_history: Array<{
    exam_id: number;
    exam_title: string;
    score: number;
    submit_time: string;
  }>;
  radar_scores: Record<string, number>;
  strengths: string[];
  weaknesses: string[];
}

export type GradeLevel = '10' | '11' | '12' | 'HSG' | 'OTHER';

export interface ClassRoom {
  id: number;
  name: string;
  code: string;
  grade: GradeLevel;
  grade_display: string;
  school_year: string;
  description: string;
  teacher: number;
  teacher_name?: string;
  teacher_username?: string;
  students_count: number;
  created_at: string;
  updated_at: string;
}

export interface ClassRoomDetail extends ClassRoom {
  students: User[];
}

export interface StudentExamTrackingCompleted {
  exam_id: number;
  exam_title: string;
  exam_type: string;
  duration_minutes: number;
  max_scale: number;
  best_score: number;
  latest_score: number;
  latest_session_id: number;
  best_session_id: number;
  latest_status: string;
  attempts_used: number;
  max_attempts: number;
  submit_time: string | null;
  violation_count: number;
}

export interface StudentExamTrackingInProgress {
  exam_id: number;
  exam_title: string;
  exam_type: string;
  duration_minutes: number;
  session_id: number;
  start_time: string | null;
  violation_count: number;
}

export interface StudentExamTrackingNotStarted {
  exam_id: number;
  exam_title: string;
  exam_type: string;
  duration_minutes: number;
  assigned_classes: string;
  assigned_start_time: string | null;
  assigned_end_time: string | null;
  deadline_status: 'UPCOMING' | 'OPEN' | 'EXPIRED';
}

export interface StudentExamTrackingData {
  student: {
    id: number;
    username: string;
    full_name: string;
    class_name: string;
    enrolled_classes: string[];
    student_id: string;
    phone_number: string;
  };
  summary: {
    total_assigned: number;
    completed_count: number;
    in_progress_count: number;
    not_started_count: number;
    completion_rate: number;
    average_score: number;
  };
  completed_exams: StudentExamTrackingCompleted[];
  in_progress_exams: StudentExamTrackingInProgress[];
  not_started_exams: StudentExamTrackingNotStarted[];
}

export interface HsgReportStudentSummary {
  stt: number;
  session_id: number;
  student_id: number;
  student_code?: string;
  student_name: string;
  username: string;
  school_name?: string;
  province?: string;
  class_name: string;
  selected_branch: string;
  effective_branch?: 'CS' | 'ICT' | 'NONE';
  p1_correct: number;
  p1_wrong: number;
  p1_total: number;
  p1_rate: number;
  p1_score: number;
  p2_correct_subitems: number;
  p2_total_subitems: number;
  p2_score: number;
  p2_common?: Part2SectionSummaryItem;
  p2_cs?: Part2SectionSummaryItem;
  p2_ict?: Part2SectionSummaryItem;
  conclusion_formula?: string;
  total_score: number;
  rank: number;
  rank_overall?: number;
  rank_in_school?: number;
  award_code?: 'FIRST' | 'SECOND' | 'THIRD' | 'HONORABLE' | 'NONE' | string;
  award_label?: string;
  note: string;
}

export interface HsgDescriptiveStat {
  metric: string;
  part1: number;
  part2: number;
  total: number;
  rate_pct: number;
  comment: string;
}

export interface HsgPart2Header {
  question_id: number;
  order_number: number;
  label: string;
  branch: string;
  branch_label: string;
  competency_category: string;
  competency_display: string;
}

export interface HsgPart2MatrixRow {
  student_id: number;
  student_name: string;
  selected_branch: string;
  cells: Array<{
    question_id: number;
    skipped: boolean;
    score: number | null;
    subitems: number | null;
    subitem_details?: QuestionStudentSubitem[];
    correct_items?: string[];
    wrong_items?: string[];
    unanswered_items?: string[];
  }>;
  total_part2_score: number;
}

export interface HsgPart1DetailRow {
  question_id: number;
  number: number;
  content_snippet: string;
  competency_category: string;
  competency_display: string;
  difficulty_level: string;
  difficulty_display: string;
  observed_level: string;
  correct_answer: string;
  choices: Array<{
    student_id: number;
    student_name: string;
    chosen: string;
    is_correct: boolean;
  }>;
  correct_count: number;
  wrong_count: number;
  wrong_rate: number;
  wrong_students: string[];
}

export interface HsgPart2ScoreRow {
  question_id: number;
  number: number;
  label: string;
  branch: string;
  branch_label: string;
  competency_display: string;
  key_a: string;
  key_b: string;
  key_c: string;
  key_d: string;
  student_results: Array<{
    student_id: number;
    skipped: boolean;
    subitems_correct: number | null;
    score: number | null;
    subitem_details?: QuestionStudentSubitem[];
    correct_items?: string[];
    wrong_items?: string[];
    unanswered_items?: string[];
  }>;
}

export interface HsgPart2SubitemRow {
  question_id: number;
  question_number: number;
  question_label: string;
  branch: string;
  branch_label: string;
  sub_label: string;
  correct_answer: string;
  active_students: number;
  choices: Array<{
    student_id: number;
    skipped: boolean;
    chosen: string;
    is_correct: boolean | null;
  }>;
  correct_count: number;
  wrong_count: number;
  wrong_rate: number;
  wrong_students: string[];
}

export interface HsgKnowledgeGap {
  category: string;
  category_display: string;
  total_checks: number;
  wrong_checks: number;
  error_rate: number;
  accuracy_rate: number;
  priority: 'CAO' | 'TRUNG BÌNH' | 'ỔN ĐỊNH';
  weak_questions: string[];
  recommendation: string;
}

export interface HsgReportData {
  exam_id: number;
  exam_title: string;
  selected_class: string;
  selected_school?: string;
  available_schools?: string[];
  available_classes?: string[];
  award_scope?: 'ALL' | 'FILTERED' | string;
  award_config?: AwardConfig;
  award_summary?: AwardSummary;
  school_medal_tally?: SchoolMedalTallyItem[];
  student_count: number;
  scoring_rule_text: string;
  max_scales: {
    part1: number;
    part2: number;
    total: number;
    p1_questions: number;
    p2_subitems: number;
  };
  student_summaries: HsgReportStudentSummary[];
  descriptive_stats: HsgDescriptiveStat[];
  part2_question_headers: HsgPart2Header[];
  part2_matrix_by_student: HsgPart2MatrixRow[];
  part1_details: HsgPart1DetailRow[];
  part2_question_scores: HsgPart2ScoreRow[];
  part2_subitem_details: HsgPart2SubitemRow[];
  knowledge_gaps: HsgKnowledgeGap[];
}


