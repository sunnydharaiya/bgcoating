// src/services/academyService.js
import { getApiBaseUrl, getAuthToken } from '../utils/api';

const STORAGE_KEY = 'bg_academy_lms_state_v1';
const BASE_PATH = '/api/v1/modules/academy-lms';

const DEFAULT_EXAM_QUESTIONS = [
  {
    id: 1,
    question: 'What is the minimum permissible temperature difference between the steel surface temperature (Ts) and ambient dew point temperature (Td) prior to abrasive blasting or painting?',
    options: [
      'Ts ≥ Td + 1.5°C',
      'Ts ≥ Td + 3.0°C (Mandatory ISO 8502-4 / SSPC rule)',
      'Ts ≥ Td + 5.0°C',
      'Ts must equal Td',
    ],
    correct: 1,
  },
  {
    id: 2,
    question: 'Under SSPC-PA 2 (Level 3), what is the allowable tolerance for an individual spot DFT measurement relative to the specified Nominal DFT (NDFT)?',
    options: [
      '70% to 130% of NDFT',
      '80% to 120% of NDFT',
      '90% to 110% of NDFT',
      'Must exactly equal 100% of NDFT',
    ],
    correct: 1,
  },
  {
    id: 3,
    question: 'In the ISO 8502-9 Bresle patch method, what is the maximum recommended soluble salt contamination threshold for immersion tank coatings?',
    options: [
      '< 20 mg/m² (or < 2 µg/cm²)',
      '< 50 mg/m²',
      '< 100 mg/m²',
      '< 250 mg/m²',
    ],
    correct: 0,
  },
  {
    id: 4,
    question: 'When performing a mandatory 180° mandrel bend test on a Twin-Wire Arc TSA coupon (ISO 2063), what indicates an acceptable pass result?',
    options: [
      'Complete spalling and delamination along the bend',
      'Micro-cracking acceptable but zero flaking or spalling from substrate',
      'Total separation of the aluminum layer',
      'Coating must melt during bending',
    ],
    correct: 1,
  },
];

const DEFAULT_COURSES = [
  {
    id: 'course-1',
    code: 'course-1',
    title: 'Industrial Blaster Qualification (ISO 8501-1 & SSPC-SP 10)',
    category: 'Surface Preparation',
    level: 'Operator Level',
    duration_hours: 16,
    duration: '16 Hours · 4 Modules',
    is_pro: false,
    rating: '4.9/5.0',
    summary: 'Comprehensive training on abrasive blast cleaning, nozzle hypodermic pressure testing, anchor profile Rz control, Bresle soluble salt extraction, and OSHA/ISO blast safety.',
    modules: [
      'Module 1: Substrate Pre-cleaning & Solvent Degreasing (SSPC-SP 1)',
      'Module 2: Abrasive Media Selection & Mesh Grading (Garnet vs. Slag vs. Grit)',
      'Module 3: Visual Cleanliness Assessment to ISO 8501-1 Sa 2.5 & Sa 3.0',
      'Module 4: Surface Profile Comparator & Needle Gauge Evaluation',
    ],
    examQuestions: DEFAULT_EXAM_QUESTIONS,
  },
  {
    id: 'course-2',
    code: 'course-2',
    title: 'Airless Spray Painter Masterclass (SSPC-PA 2 & ASTM D4541)',
    category: 'Application & Film Control',
    level: 'Applicator Level',
    duration_hours: 20,
    duration: '20 Hours · 5 Modules',
    is_pro: false,
    rating: '4.95/5.0',
    summary: 'Master multi-coat liquid coating application, 68:1 airless spray pump calibration, stripe coating protocols, WFT comb measurement, and SSPC-PA 2 Level 3 DFT distribution.',
    modules: [
      'Module 1: Two-Pack Mixing, Induction Time & Pot Life Management',
      'Module 2: Airless Spray Technique & Overlap Consistency',
      'Module 3: Stripe Coating Critical Geometries (Welds, Bolts, Edges)',
      'Module 4: SSPC-PA 2 DFT Compliance & Gauge Calibration',
      'Module 5: ASTM D4541 Hydraulic Pull-off Adhesion Testing',
    ],
    examQuestions: DEFAULT_EXAM_QUESTIONS,
  },
  {
    id: 'course-3',
    code: 'course-3',
    title: 'Thermal Spray Aluminium (TSA) Specialist (ISO 2063 / NORSOK M-501)',
    category: 'Specialized Systems',
    level: 'Specialist Level',
    duration_hours: 24,
    duration: '24 Hours · 6 Modules',
    is_pro: true,
    rating: '5.0/5.0',
    summary: 'Advanced Twin-Wire Arc thermal spray application for high-temperature offshore flare headers, CUI piping, 180° mandrel bend testing, and silicone sealer application.',
    modules: [
      'Module 1: TSA Fundamentals & Sacrificial Cathodic Protection Mechanism',
      'Module 2: Twin-Wire Arc Equipment & Electrical Arc Tuning (Volts/Amps)',
      'Module 3: Surface Preparation for TSA: Sa 3.0 White Metal & 75-100 µm Angular Rz',
      'Module 4: 180° Mandrel Bend Test & Cut-Grid Assessment',
      'Module 5: Pull-Off Adhesion Criteria (>= 7.0 MPa)',
      'Module 6: Sealer Penetration & Overcoating Windows',
    ],
    examQuestions: DEFAULT_EXAM_QUESTIONS,
  },
  {
    id: 'course-4',
    code: 'course-4',
    title: 'Coating Inspector Pre-Exam Prep (AMPP / NACE & FROSIO)',
    category: 'Inspection & QA/QC',
    level: 'Inspector / QA/QC',
    duration_hours: 32,
    duration: '32 Hours · 6 Modules',
    is_pro: true,
    rating: '4.98/5.0',
    summary: 'The industry benchmark prep course for NACE Coating Inspector Program (CIP Levels 1, 2, 3) and FROSIO certifications covering corrosion science, standards, and ITP formulation.',
    modules: [
      'Module 1: Corrosion Chemistry & Environmental Classification (ISO 12944-2)',
      'Module 2: Psychrometric Readings & Dew Point Delta Calculations',
      'Module 3: Visual Standards (SSPC-VIS 1 / ISO 8501-1)',
      'Module 4: Non-Destructive Testing (DFT, Holiday Spark, Pinhole)',
      'Module 5: Destructive Adhesion & Cross-Hatch Evaluation',
      'Module 6: Quality Documentation & Daily CIR Inspection Records',
    ],
    examQuestions: DEFAULT_EXAM_QUESTIONS,
  },
];

const COURSE_DISPLAY_META = {
  'course-1': { rating: '4.9/5.0' },
  'course-2': { rating: '4.95/5.0' },
  'course-3': { rating: '5.0/5.0' },
  'course-4': { rating: '4.98/5.0' },
};

function getHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };
  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Token ${token}`;
  }
  return headers;
}

function formatCourse(row) {
  const modules = Array.isArray(row.modules_json) ? row.modules_json : (row.modules || []);
  const questions = Array.isArray(row.exam_questions_json) && row.exam_questions_json.length > 0
    ? row.exam_questions_json
    : (row.examQuestions || DEFAULT_EXAM_QUESTIONS);
  const meta = COURSE_DISPLAY_META[row.code] || { rating: '4.9/5.0' };
  const hours = Number(row.duration_hours) || 16;

  return {
    id: row.code || String(row.id),
    dbId: typeof row.id === 'number' ? row.id : undefined,
    code: row.code || String(row.id),
    title: row.title,
    category: row.category,
    level: row.level || 'Operator Level',
    duration_hours: hours,
    duration: row.duration || `${hours} Hours · ${modules.length} Modules`,
    is_pro: Boolean(row.is_pro),
    rating: row.rating || meta.rating,
    enrolled: row.enrolled || (typeof row.enrollment_count === 'number' ? `${row.enrollment_count.toLocaleString()} Students` : null),
    summary: row.description || row.summary || '',
    modules,
    examQuestions: questions,
  };
}

class AcademyService {
  getLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          courses: Array.isArray(parsed.courses) && parsed.courses.length ? parsed.courses : DEFAULT_COURSES,
          enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
          examAttempts: Array.isArray(parsed.examAttempts) ? parsed.examAttempts : [],
        };
      }
    } catch (e) {
      console.warn('[AcademyService] Error reading local state:', e);
    }
    return {
      courses: DEFAULT_COURSES,
      enrollments: [],
      examAttempts: [],
    };
  }

  saveLocalState(partial) {
    try {
      const current = this.getLocalState();
      const next = { ...current, ...partial };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    } catch (e) {
      console.warn('[AcademyService] Error saving local state:', e);
      return null;
    }
  }

  async getCourses() {
    const baseUrl = getApiBaseUrl();
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/courses/`, {
        method: 'GET',
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data) ? data : (data.results || []);
        const formatted = rawList.map(formatCourse);
        if (formatted.length > 0) {
          this.saveLocalState({ courses: formatted });
          return formatted;
        }
      }
    } catch (err) {
      console.warn('[AcademyService] Network error fetching courses, using local cache:', err);
    }
    return this.getLocalState().courses;
  }

  async getEnrollments() {
    const baseUrl = getApiBaseUrl();
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/enrollments/`, {
        method: 'GET',
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.results || []);
        this.saveLocalState({ enrollments: list });
        return list;
      }
    } catch (err) {
      console.warn('[AcademyService] Network error fetching enrollments:', err);
    }
    return this.getLocalState().enrollments;
  }

  async getExamAttempts() {
    const baseUrl = getApiBaseUrl();
    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/exam-attempts/`, {
        method: 'GET',
        headers: getHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.results || []);
        this.saveLocalState({ examAttempts: list });
        return list;
      }
    } catch (err) {
      console.warn('[AcademyService] Network error fetching exam attempts:', err);
    }
    return this.getLocalState().examAttempts;
  }

  async enrollCourse(course) {
    const courseIdentifier = course?.dbId || course?.code || course?.id || course;
    const courseCode = course?.code || course?.id || String(course);
    const baseUrl = getApiBaseUrl();

    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/enrollments/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ course: courseIdentifier }),
      });
      if (res.ok) {
        const saved = await res.json();
        const state = this.getLocalState();
        const filtered = state.enrollments.filter(
          e => String(e.course) !== String(saved.course) && e.course_code !== saved.course_code
        );
        this.saveLocalState({ enrollments: [saved, ...filtered] });
        return saved;
      }
    } catch (err) {
      console.warn('[AcademyService] Remote enroll failed, saving locally:', err);
    }

    const state = this.getLocalState();
    const existing = state.enrollments.find(
      e => e.course_code === courseCode || String(e.course) === String(courseIdentifier)
    );
    if (existing) return existing;

    const localEnrollment = {
      id: `local_enr_${Date.now()}`,
      course: course?.dbId || courseCode,
      course_code: courseCode,
      course_title: course?.title || '',
      progress_pct: 0,
      completed_lessons: [],
      status: 'Enrolled',
      enrolled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.saveLocalState({ enrollments: [localEnrollment, ...state.enrollments] });
    return localEnrollment;
  }

  async updateProgress(enrollment, course, completedLessons) {
    const totalModules = (course?.modules || []).length;
    const uniqueLessons = Array.from(new Set(completedLessons)).sort((a, b) => a - b);
    const pct = totalModules > 0 ? Math.round((uniqueLessons.length / totalModules) * 1000) / 10 : 0;
    const nextStatus = pct >= 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Enrolled';

    const courseIdentifier = course?.dbId || course?.code || course?.id;
    const courseCode = course?.code || course?.id;
    const baseUrl = getApiBaseUrl();

    try {
      const hasRemoteId = enrollment?.id && !String(enrollment.id).startsWith('local_');
      const url = hasRemoteId
        ? `${baseUrl}${BASE_PATH}/enrollments/${enrollment.id}/`
        : `${baseUrl}${BASE_PATH}/enrollments/`;
      const method = hasRemoteId ? 'PATCH' : 'POST';
      const body = hasRemoteId
        ? { completed_lessons: uniqueLessons }
        : { course: courseIdentifier, completed_lessons: uniqueLessons };

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const saved = await res.json();
        const state = this.getLocalState();
        const filtered = state.enrollments.filter(
          e => String(e.course) !== String(saved.course) && e.course_code !== saved.course_code
        );
        this.saveLocalState({ enrollments: [saved, ...filtered] });
        return saved;
      }
    } catch (err) {
      console.warn('[AcademyService] Remote progress update failed, saving locally:', err);
    }

    const state = this.getLocalState();
    const localUpdated = {
      ...(enrollment || {}),
      id: enrollment?.id || `local_enr_${Date.now()}`,
      course: course?.dbId || courseCode,
      course_code: courseCode,
      course_title: course?.title || '',
      completed_lessons: uniqueLessons,
      progress_pct: pct,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    };
    const filtered = state.enrollments.filter(
      e => e.course_code !== courseCode && String(e.course) !== String(courseIdentifier)
    );
    this.saveLocalState({ enrollments: [localUpdated, ...filtered] });
    return localUpdated;
  }

  async submitExam(course, answersJson) {
    const courseIdentifier = course?.dbId || course?.code || course?.id;
    const courseCode = course?.code || course?.id;
    const questions = course?.examQuestions || DEFAULT_EXAM_QUESTIONS;
    const baseUrl = getApiBaseUrl();

    try {
      const res = await fetch(`${baseUrl}${BASE_PATH}/exam-attempts/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          course: courseIdentifier,
          answers_json: answersJson,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        const state = this.getLocalState();
        this.saveLocalState({ examAttempts: [saved, ...state.examAttempts] });
        return saved;
      }
    } catch (err) {
      console.warn('[AcademyService] Remote exam submit failed, grading locally:', err);
    }

    const correctCount = questions.filter(q => answersJson[q.id] === q.correct || answersJson[String(q.id)] === q.correct).length;
    const scorePct = questions.length > 0 ? Math.round((correctCount / questions.length) * 1000) / 10 : 0;
    const passed = scorePct >= 75;
    const certCode = passed
      ? `BG-LMS-${String(courseCode).toUpperCase().replace(/[^A-Z0-9]/g, '')}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
      : '';

    const localAttempt = {
      id: `local_att_${Date.now()}`,
      course: course?.dbId || courseCode,
      course_code: courseCode,
      course_title: course?.title || '',
      score_pct: scorePct,
      passed,
      answers_json: answersJson,
      certificate_code: certCode,
      created_at: new Date().toISOString(),
    };
    const state = this.getLocalState();
    this.saveLocalState({ examAttempts: [localAttempt, ...state.examAttempts] });
    return localAttempt;
  }

  async syncGuestProgressAfterLogin() {
    const baseUrl = getApiBaseUrl();
    try {
      const local = this.getLocalState();
      const enrollmentIds = (local.enrollments || [])
        .map(e => e.id)
        .filter(id => typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id)));
      const attemptIds = (local.examAttempts || [])
        .map(a => a.id)
        .filter(id => typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id)));

      await fetch(`${baseUrl}${BASE_PATH}/claim-guest-data/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          enrollment_ids: enrollmentIds,
          attempt_ids: attemptIds,
        }),
      });

      const [courses, enrollments, examAttempts] = await Promise.all([
        this.getCourses(),
        this.getEnrollments(),
        this.getExamAttempts(),
      ]);
      return { courses, enrollments, examAttempts };
    } catch (err) {
      console.warn('[AcademyService] Error syncing guest academy progress:', err);
      return null;
    }
  }
}

export const academyService = new AcademyService();
export default academyService;
