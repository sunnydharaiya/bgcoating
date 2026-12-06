import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Award,
  CheckCircle2,
  Circle,
  HelpCircle,
  ChevronRight,
  RotateCcw,
  Check,
  ShieldCheck,
  Star,
  Plus,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { academyService } from '../services/academyService';

export default function AcademyLmsPage() {
  const { addToast } = useToast();

  const initialLocal = useMemo(() => academyService.getLocalState(), []);

  const [activeTab, setActiveTab] = useState('courses'); // 'courses', 'exam'
  const [courses, setCourses] = useState(initialLocal.courses);
  const [enrollments, setEnrollments] = useState(initialLocal.enrollments);
  const [examAttempts, setExamAttempts] = useState(initialLocal.examAttempts);
  const [selectedCourse, setSelectedCourse] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Practice Exam State
  const [examAnswers, setExamAnswers] = useState({});
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [latestAttempt, setLatestAttempt] = useState(null);
  const [isSubmittingExam, setIsSubmittingExam] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadAcademyData = async () => {
      setIsLoading(true);
      try {
        const [courseList, enrollmentList, attemptList] = await Promise.all([
          academyService.getCourses(),
          academyService.getEnrollments(),
          academyService.getExamAttempts(),
        ]);
        if (!mounted) return;
        if (Array.isArray(courseList) && courseList.length > 0) {
          setCourses(courseList);
        }
        if (Array.isArray(enrollmentList)) {
          setEnrollments(enrollmentList);
        }
        if (Array.isArray(attemptList)) {
          setExamAttempts(attemptList);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    loadAcademyData();
    return () => {
      mounted = false;
    };
  }, []);

  const activeCourse = courses[selectedCourse] || courses[0];

  const getEnrollmentForCourse = (course) => {
    if (!course) return null;
    return enrollments.find(
      e =>
        (course.dbId && String(e.course) === String(course.dbId)) ||
        e.course_code === course.code ||
        String(e.course) === String(course.id)
    ) || null;
  };

  const getLatestPassedAttemptForCourse = (course) => {
    if (!course) return null;
    return examAttempts.find(
      a =>
        a.passed &&
        ((course.dbId && String(a.course) === String(course.dbId)) ||
          a.course_code === course.code ||
          String(a.course) === String(course.id))
    ) || null;
  };

  const activeEnrollment = getEnrollmentForCourse(activeCourse);
  const completedLessons = activeEnrollment?.completed_lessons || [];
  const activeCertAttempt = getLatestPassedAttemptForCourse(activeCourse);

  const examQuestions = activeCourse?.examQuestions || [];

  const handleSelectCourse = (idx) => {
    setSelectedCourse(idx);
    setExamAnswers({});
    setExamSubmitted(false);
    setLatestAttempt(null);
  };

  const handleEnroll = async (course) => {
    if (!course) return;
    const saved = await academyService.enrollCourse(course);
    setEnrollments(prev => {
      const filtered = prev.filter(
        e => e.course_code !== saved.course_code && String(e.course) !== String(saved.course)
      );
      return [saved, ...filtered];
    });
    addToast('Enrolled in Course', `You are now enrolled in ${course.title}.`, 'success');
  };

  const handleToggleLesson = async (lessonIdx) => {
    if (!activeCourse) return;
    const current = new Set(completedLessons);
    if (current.has(lessonIdx)) {
      current.delete(lessonIdx);
    } else {
      current.add(lessonIdx);
    }
    const nextLessons = Array.from(current).sort((a, b) => a - b);
    const updated = await academyService.updateProgress(activeEnrollment, activeCourse, nextLessons);
    setEnrollments(prev => {
      const filtered = prev.filter(
        e => e.course_code !== updated.course_code && String(e.course) !== String(updated.course)
      );
      return [updated, ...filtered];
    });
  };

  const handleSelectAnswer = (qId, optionIdx) => {
    setExamAnswers(prev => ({ ...prev, [qId]: optionIdx }));
  };

  const handleExamSubmit = async (e) => {
    e.preventDefault();
    if (!activeCourse || isSubmittingExam) return;
    setIsSubmittingExam(true);
    try {
      const attempt = await academyService.submitExam(activeCourse, examAnswers);
      setLatestAttempt(attempt);
      setExamSubmitted(true);
      setExamAttempts(prev => [attempt, ...prev]);

      // Refresh enrollments in case backend auto-enrolled/completed on pass
      const refreshedEnrollments = await academyService.getEnrollments();
      if (Array.isArray(refreshedEnrollments)) {
        setEnrollments(refreshedEnrollments);
      }

      addToast(
        attempt.passed ? 'Exam Passed & Recorded' : 'Exam Graded',
        attempt.passed
          ? `Score: ${attempt.score_pct}% — Certificate ${attempt.certificate_code || 'issued'}.`
          : `Score: ${attempt.score_pct}% — Review modules and retake to achieve 75%+.`,
        attempt.passed ? 'success' : 'warning'
      );
    } finally {
      setIsSubmittingExam(false);
    }
  };

  const localScoreCount = Object.entries(examAnswers).filter(([qId, ans]) => {
    const q = examQuestions.find(item => item.id === Number(qId) || String(item.id) === String(qId));
    return q && q.correct === ans;
  }).length;
  const totalQuestions = examQuestions.length || 4;
  const displayScorePct = latestAttempt
    ? Number(latestAttempt.score_pct)
    : Math.round((localScoreCount / totalQuestions) * 100);
  const passed = latestAttempt ? Boolean(latestAttempt.passed) : displayScorePct >= 75;

  return (
    <div className="space-y-6 w-full pb-12 animate-in fade-in duration-200 font-sans">

      {/* Header Banner */}
      <div className="bg-white border border-[#D8DEE5] rounded-2xl p-5 md:p-6 shadow-[0_2px_8px_rgba(20,24,32,0.06)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg md:text-xl font-extrabold text-[#1B222C] font-rajdhani tracking-wide">
              Industrial Coating &amp; Corrosion LMS Academy
            </h1>
          </div>
          <p className="text-xs text-[#7E8B99] mt-1 font-sans">
            Professional qualification curricula, interactive exam simulations, NACE/AMPP inspector prep, and digital certification.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveTab('courses')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'courses'
                ? 'bg-gradient-to-r from-[#E87B1E] to-[#9E1B1E] text-white shadow-xs font-rajdhani uppercase tracking-wider'
                : 'bg-[#F7F8FA] border border-[#D8DEE5] text-[#4E5B6A] hover:bg-[#FFF4E3] hover:text-[#9E1B1E]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Courses Catalog</span>
          </button>

          <button
            onClick={() => setActiveTab('exam')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'exam'
                ? 'bg-gradient-to-r from-[#E87B1E] to-[#9E1B1E] text-white shadow-xs font-rajdhani uppercase tracking-wider'
                : 'bg-[#F7F8FA] border border-[#D8DEE5] text-[#4E5B6A] hover:bg-[#FFF4E3] hover:text-[#9E1B1E]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Practice Exam Simulator</span>
          </button>
        </div>
      </div>

      {activeTab === 'courses' && activeCourse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

          {/* Courses List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-slate-900 uppercase font-mono tracking-wider flex items-center gap-2">
                <span className="text-[#F7941D]">|</span> Accredited Training Programs
              </h2>
              {isLoading && (
                <span className="text-[11px] font-mono text-slate-400">Syncing catalog...</span>
              )}
            </div>

            <div className="space-y-4">
              {courses.map((course, idx) => {
                const isSelected = selectedCourse === idx;
                const enrollment = getEnrollmentForCourse(course);
                const cert = getLatestPassedAttemptForCourse(course);
                return (
                  <div
                    key={course.id}
                    onClick={() => handleSelectCourse(idx)}
                    className={`bg-white border rounded-3xl p-5 cursor-pointer transition shadow-xs space-y-3 ${
                      isSelected
                        ? 'border-[#F7941D] ring-2 ring-[#F7941D]/20 shadow-md'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="bg-amber-50 text-[#D97706] font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border border-amber-200">
                          {course.category}
                        </span>
                        {enrollment && (
                          <span className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            enrollment.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}>
                            {enrollment.status} · {Math.round(enrollment.progress_pct || 0)}%
                          </span>
                        )}
                        {cert && (
                          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Certified</span>
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-500">{course.duration}</span>
                    </div>

                    <h3 className="text-sm font-extrabold text-slate-900 leading-snug">{course.title}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{course.summary}</p>

                    <div className="flex items-center justify-between text-xs text-slate-600 font-mono pt-2 border-t border-slate-100">
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>{course.rating}{course.enrolled ? ` (${course.enrolled})` : ''}</span>
                      </span>
                      <span className="text-[#D97706] font-bold flex items-center gap-1">
                        <span>View Syllabus</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Course Syllabus Card */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-gradient-to-br from-white to-amber-50/20 border-2 border-amber-200/80 rounded-3xl p-6 shadow-sm space-y-5 sticky top-20">
              <div className="border-b border-amber-100 pb-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-extrabold text-[#D97706] uppercase tracking-wider block">
                    Course Syllabus &amp; Modules
                  </span>
                  {activeEnrollment ? (
                    <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      {Math.round(activeEnrollment.progress_pct || 0)}% Complete
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEnroll(activeCourse)}
                      className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#D97706] bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-md transition cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Enroll Now</span>
                    </button>
                  )}
                </div>
                <h3 className="text-base font-extrabold text-slate-900 mt-1">
                  {activeCourse.title}
                </h3>

                {activeEnrollment && (
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.round(activeEnrollment.progress_pct || 0))}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {(activeCourse.modules || []).map((mod, i) => {
                  const isDone = completedLessons.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleToggleLesson(i)}
                      className={`w-full text-left p-3 border rounded-xl flex items-start gap-2.5 shadow-xs transition cursor-pointer ${
                        isDone
                          ? 'bg-emerald-50/60 border-emerald-300'
                          : 'bg-white border-slate-200 hover:border-amber-300'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                      )}
                      <span className={`text-xs font-semibold leading-tight ${isDone ? 'text-emerald-900' : 'text-slate-800'}`}>
                        {mod}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeCertAttempt && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="text-xs">
                      <div className="font-bold text-emerald-900">Credential Issued</div>
                      <div className="font-mono text-[11px] text-emerald-700">{activeCertAttempt.certificate_code}</div>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-emerald-800">
                    {Math.round(activeCertAttempt.score_pct)}%
                  </span>
                </div>
              )}

              <button
                onClick={() => setActiveTab('exam')}
                className="w-full py-3 bg-[#F7941D] hover:bg-[#D97706] text-slate-950 font-extrabold rounded-2xl text-xs transition flex items-center justify-center gap-2 shadow cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Take Certification Practice Exam</span>
              </button>
            </div>
          </div>

        </div>
      )}

      {activeTab === 'exam' && activeCourse && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs max-w-3xl mx-auto space-y-6 animate-in fade-in">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <span className="text-[10px] font-mono font-extrabold text-[#D97706] uppercase tracking-wider block">
                Official Knowledge Evaluation · {activeCourse.code}
              </span>
              <h2 className="text-base font-extrabold text-slate-900">
                {activeCourse.title}
              </h2>
            </div>
            <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
              {totalQuestions} Questions · Passing: 75%
            </span>
          </div>

          <form onSubmit={handleExamSubmit} className="space-y-6">
            {examQuestions.map((q, idx) => (
              <div key={q.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white font-mono text-xs flex items-center justify-center shrink-0 font-bold">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-900 leading-snug">{q.question}</span>
                </div>

                <div className="space-y-2 pl-7">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = examAnswers[q.id] === optIdx;
                    const isCorrect = q.correct === optIdx;
                    const isWrong = isSelected && !isCorrect;

                    let optionClass = 'bg-white border-slate-200 text-slate-700 hover:border-slate-300';
                    if (isSelected && !examSubmitted) {
                      optionClass = 'bg-amber-50 border-[#F7941D] text-slate-900 font-bold';
                    } else if (examSubmitted) {
                      if (isCorrect) optionClass = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-bold';
                      else if (isWrong) optionClass = 'bg-rose-50 border-rose-500 text-rose-900 font-bold';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => !examSubmitted && handleSelectAnswer(q.id, optIdx)}
                        className={`w-full text-left p-2.5 rounded-xl border text-xs transition cursor-pointer flex items-center justify-between ${optionClass}`}
                      >
                        <span>{opt}</span>
                        {isSelected && !examSubmitted && <Circle className="w-3.5 h-3.5 text-[#D97706] fill-[#D97706] shrink-0" />}
                        {examSubmitted && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {!examSubmitted ? (
              <button
                type="submit"
                disabled={isSubmittingExam}
                className="w-full py-3 bg-[#F7941D] hover:bg-[#D97706] disabled:opacity-60 text-slate-950 font-extrabold rounded-2xl text-xs transition flex items-center justify-center gap-2 shadow cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{isSubmittingExam ? 'Grading Exam...' : 'Submit Exam for Evaluation'}</span>
              </button>
            ) : (
              <div className="space-y-4">
                <div className={`p-4 rounded-2xl text-center font-mono ${
                  passed ? 'bg-emerald-50 border border-emerald-200 text-emerald-900' : 'bg-rose-50 border border-rose-200 text-rose-900'
                }`}>
                  <span className="text-xs uppercase font-bold block">Assessment Result</span>
                  <span className="text-2xl font-black block mt-0.5">
                    {localScoreCount} / {totalQuestions} Correct ({displayScorePct.toFixed(0)}%) — {passed ? 'PASSED (QUALIFIED)' : 'FAILED (RETAKE REQUIRED)'}
                  </span>
                  {latestAttempt?.certificate_code && (
                    <span className="text-xs font-bold block mt-1.5 text-emerald-700">
                      Certificate ID: {latestAttempt.certificate_code}
                    </span>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setExamAnswers({});
                      setExamSubmitted(false);
                      setLatestAttempt(null);
                    }}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Retake Assessment</span>
                  </button>

                  {passed && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('courses')}
                      className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow cursor-pointer"
                    >
                      <Award className="w-4 h-4 text-[#F7941D]" />
                      <span>Back to Courses</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

    </div>
  );
}
