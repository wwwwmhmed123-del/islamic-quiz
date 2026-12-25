'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  CATEGORIES,
  QUESTIONS,
  type CategoryId,
  type Question,
} from '@/data/questions';
import {
  playCorrectSound,
  playWrongSound,
  playFinishSound,
} from '@/lib/sound';

type GamePhase = 'lobby' | 'playing' | 'results';

interface AnsweredRecord {
  question: Question;
  selectedIndex: number;
  isCorrect: boolean;
  pointsEarned: number;
}

const DURATION_OPTIONS = [
  { seconds: 60, label: '60 ثانية', sub: 'تحدي خاطف' },
  { seconds: 90, label: '90 ثانية', sub: 'التحدي القياسي' },
  { seconds: 120, label: '120 ثانية', sub: 'ماراثون المعرفة' },
];

const OPTION_LETTERS = ['أ', 'ب', 'ج', 'د'];

const DIFFICULTY_LABELS: Record<Question['difficulty'], string> = {
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'متقدم',
};

const HIGH_SCORE_STORAGE_KEY = 'islamic_quiz_high_score_v1';

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getCategoryName(categoryId: Exclude<CategoryId, 'all'>): string {
  return CATEGORIES.find((c) => c.id === categoryId)?.name ?? categoryId;
}

function getMultiplier(streak: number): number {
  if (streak >= 8) return 3;
  if (streak >= 5) return 2;
  if (streak >= 3) return 1.5;
  return 1;
}

export default function QuizGame() {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [duration, setDuration] = useState<number>(60);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [highScore, setHighScore] = useState<number>(0);

  // Active game state
  const [deck, setDeck] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreak, setBestStreak] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [history, setHistory] = useState<AnsweredRecord[]>([]);
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [shakeCard, setShakeCard] = useState<boolean>(false);

  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load high score and register PWA service worker on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!Number.isNaN(parsed)) {
          setHighScore(parsed);
        }
      }
    } catch {
      // Ignore storage access errors
    }

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/islamic-quiz/sw.js').catch(() => {});
    }
  }, []);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  const finishGame = useCallback(
    (finalScore: number) => {
      clearAdvanceTimer();
      setPhase('results');
      playFinishSound(soundEnabled);

      setHighScore((prevHigh) => {
        if (finalScore > prevHigh) {
          setIsNewRecord(true);
          try {
            localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(finalScore));
          } catch {
            // Ignore storage errors
          }
          return finalScore;
        }
        setIsNewRecord(false);
        return prevHigh;
      });
    },
    [clearAdvanceTimer, soundEnabled]
  );

  // Countdown timer during 'playing'
  useEffect(() => {
    if (phase !== 'playing') return;

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [phase]);

  // Trigger finish when timeLeft hits 0
  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      finishGame(score);
    }
  }, [phase, timeLeft, score, finishGame]);

  const startGame = useCallback(() => {
    clearAdvanceTimer();
    const pool =
      selectedCategory === 'all'
        ? QUESTIONS
        : QUESTIONS.filter((q) => q.category === selectedCategory);

    const shuffled = shuffleArray(pool);
    setDeck(shuffled);
    setCurrentIndex(0);
    setTimeLeft(duration);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setSelectedOption(null);
    setHistory([]);
    setIsNewRecord(false);
    setShakeCard(false);
    setPhase('playing');
  }, [clearAdvanceTimer, duration, selectedCategory]);

  const advanceQuestion = useCallback(() => {
    clearAdvanceTimer();
    setSelectedOption(null);
    setShakeCard(false);

    setCurrentIndex((prevIdx) => {
      const nextIdx = prevIdx + 1;
      if (nextIdx >= deck.length) {
        // Reshuffle deck if user answered all questions before timer ended
        setDeck((prevDeck) => shuffleArray(prevDeck));
        return 0;
      }
      return nextIdx;
    });
  }, [clearAdvanceTimer, deck.length]);

  const handleSelectOption = useCallback(
    (optionIdx: number) => {
      if (phase !== 'playing' || selectedOption !== null) return;
      const currentQuestion = deck[currentIndex];
      if (!currentQuestion) return;

      setSelectedOption(optionIdx);
      const isCorrect = optionIdx === currentQuestion.correctIndex;

      let pointsEarned = 0;
      if (isCorrect) {
        const nextStreak = streak + 1;
        const multiplier = getMultiplier(nextStreak);
        const basePoints =
          currentQuestion.difficulty === 'hard'
            ? 20
            : currentQuestion.difficulty === 'medium'
              ? 15
              : 10;
        pointsEarned = Math.round(basePoints * multiplier);

        setScore((prev) => prev + pointsEarned);
        setStreak(nextStreak);
        setBestStreak((prev) => Math.max(prev, nextStreak));
        playCorrectSound(soundEnabled);
      } else {
        setStreak(0);
        setShakeCard(true);
        playWrongSound(soundEnabled);
      }

      setHistory((prev) => [
        ...prev,
        {
          question: currentQuestion,
          selectedIndex: optionIdx,
          isCorrect,
          pointsEarned,
        },
      ]);

      advanceTimerRef.current = setTimeout(() => {
        advanceQuestion();
      }, 1150);
    },
    [phase, selectedOption, deck, currentIndex, streak, soundEnabled, advanceQuestion]
  );

  // Keyboard shortcuts (1-4 for options, Enter/Space for next)
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedOption === null) {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          handleSelectOption(idx);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        advanceQuestion();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, selectedOption, handleSelectOption, advanceQuestion]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => clearAdvanceTimer();
  }, [clearAdvanceTimer]);

  const currentQuestion = deck[currentIndex];
  const timerPercent = Math.max(0, (timeLeft / duration) * 100);
  const timerStateClass =
    timeLeft <= 7 ? 'danger animate-urgent' : timeLeft <= 15 ? 'warning' : '';
  const timerBarClass =
    timeLeft <= 7 ? 'danger' : timeLeft <= 15 ? 'warning' : '';

  // ==================== LOBBY VIEW ====================
  if (phase === 'lobby') {
    return (
      <main className="app-shell">
        <section className="lobby-card animate-in" aria-label="إعدادات اللعبة">
          <header className="brand-header">
            <div className="brand-ornament">
              <img
                src="/islamic-quiz/icon-192.png"
                alt="شعار سابق بالخيرات MRF"
                width={76}
                height={76}
                style={{ borderRadius: '16px', display: 'block' }}
              />
            </div>
            <h1 className="brand-title">سابق بالخيرات</h1>
            <p className="brand-subtitle">
              تحدي السرعة والمعرفة الإسلامية — أجب عن أكبر عدد من الأسئلة الصحيحة قبل انتهاء الوقت!
            </p>
          </header>

          <div className="stats-strip">
            <div className="stat-chip">
              <span>أعلى نتيجة مسجلة:</span>
              <span>{highScore} نقطة</span>
            </div>
            <div className="stat-chip">
              <span>إجمالي الأسئلة المتاحة:</span>
              <span>{QUESTIONS.length} سؤالاً</span>
            </div>
          </div>

          <div>
            <span className="section-label">اختر القسم:</span>
            <div className="category-grid" role="radiogroup" aria-label="أقسام الأسئلة">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  id={`category-btn-${cat.id}`}
                  type="button"
                  role="radio"
                  aria-checked={selectedCategory === cat.id}
                  className={`category-btn ${selectedCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  <span className="category-name">{cat.name}</span>
                  <span className="category-desc">{cat.description}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="section-label">مدة التحدي:</span>
            <div className="duration-row" role="radiogroup" aria-label="مدة التحدي">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.seconds}
                  id={`duration-btn-${opt.seconds}`}
                  type="button"
                  role="radio"
                  aria-checked={duration === opt.seconds}
                  className={`duration-btn ${duration === opt.seconds ? 'active' : ''}`}
                  onClick={() => setDuration(opt.seconds)}
                >
                  <span>{opt.label}</span>
                  <span className="duration-sub">{opt.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            id="start-game-btn"
            type="button"
            className="primary-btn"
            onClick={startGame}
          >
            <span>ابدأ التحدي الآن</span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>

          <footer className="developer-footer">
            برمجة وتطوير: <strong>محمد رمضان</strong>
          </footer>
        </section>
      </main>
    );
  }

  // ==================== PLAYING VIEW ====================
  if (phase === 'playing' && currentQuestion) {
    const currentMultiplier = getMultiplier(streak);

    return (
      <main className="app-shell">
        <div className="game-hud">
          <div className="hud-group">
            <div
              id="game-timer"
              className={`hud-pill hud-timer ${timerStateClass}`}
              aria-live="polite"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>{timeLeft} ث</span>
            </div>

            <div id="game-score" className="hud-pill">
              <span>النقاط:</span>
              <span>{score}</span>
            </div>

            {streak >= 2 && (
              <div id="game-streak" className="hud-pill hud-streak">
                <span>سلسلة {streak}</span>
                {currentMultiplier > 1 && <span>(×{currentMultiplier})</span>}
              </div>
            )}
          </div>

          <div className="hud-group">
            <button
              id="toggle-sound-btn"
              type="button"
              className="icon-btn"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            >
              {soundEnabled ? (
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              ) : (
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              )}
            </button>

            <button
              id="quit-game-btn"
              type="button"
              className="icon-btn"
              onClick={() => finishGame(score)}
              aria-label="إنهاء الجولة"
              title="إنهاء الجولة"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="timer-track" aria-hidden="true">
          <div
            className={`timer-fill ${timerBarClass}`}
            style={{ width: `${timerPercent}%` }}
          />
        </div>

        <article
          key={currentQuestion.id + '-' + history.length}
          className={`question-card animate-in ${shakeCard ? 'animate-shake' : ''}`}
        >
          <div className="question-meta">
            <div className="meta-badges">
              <span className="badge badge-category">
                {getCategoryName(currentQuestion.category)}
              </span>
              <span className="badge badge-difficulty">
                {DIFFICULTY_LABELS[currentQuestion.difficulty]}
              </span>
            </div>
            <span className="question-counter">
              السؤال #{selectedOption !== null ? history.length : history.length + 1}
            </span>
          </div>

          <h2 className="question-text">{currentQuestion.question}</h2>

          <div className="options-grid">
            {currentQuestion.options.map((optionText, idx) => {
              let optionClass = 'option-btn';
              if (selectedOption !== null) {
                if (idx === currentQuestion.correctIndex) {
                  optionClass += ' correct';
                } else if (idx === selectedOption) {
                  optionClass += ' wrong';
                } else {
                  optionClass += ' dimmed';
                }
              }

              return (
                <button
                  key={idx}
                  id={`option-btn-${idx}`}
                  type="button"
                  disabled={selectedOption !== null}
                  className={optionClass}
                  onClick={() => handleSelectOption(idx)}
                >
                  <span className="option-key">{OPTION_LETTERS[idx]}</span>
                  <span>{optionText}</span>
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div
              className={`feedback-banner ${
                selectedOption === currentQuestion.correctIndex ? 'correct' : 'wrong'
              }`}
              role="status"
            >
              <div>
                <strong>
                  {selectedOption === currentQuestion.correctIndex
                    ? 'إجابة صحيحة! أحسنت. '
                    : 'إجابة غير صحيحة. '}
                </strong>
                <span>{currentQuestion.explanation}</span>
              </div>
              <button
                id="next-question-btn"
                type="button"
                className="next-inline-btn"
                onClick={advanceQuestion}
              >
                التالي
              </button>
            </div>
          )}
        </article>
      </main>
    );
  }

  // ==================== RESULTS VIEW ====================
  const totalAnswered = history.length;
  const correctCount = history.filter((item) => item.isCorrect).length;
  const accuracy =
    totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

  return (
    <main className="app-shell">
      <section className="results-card animate-in" aria-label="نتائج التحدي">
        <header className="results-header">
          {isNewRecord && (
            <div className="new-record-badge">رقم قياسي جديد!</div>
          )}
          <h1 className="results-title">انتهى التحدي!</h1>
          <p className="brand-subtitle">
            بارك الله فيك، إليك ملخص أدائك ومراجعة للأسئلة التي أجبت عنها.
          </p>
        </header>

        <div className="results-metrics">
          <div className="metric-box">
            <div className="metric-value" id="final-score">{score}</div>
            <div className="metric-label">مجموع النقاط</div>
          </div>
          <div className="metric-box">
            <div className="metric-value">
              <span dir="ltr">{correctCount} / {totalAnswered}</span>
            </div>
            <div className="metric-label">إجابات صحيحة</div>
          </div>
          <div className="metric-box">
            <div className="metric-value">{accuracy}%</div>
            <div className="metric-label">نسبة الدقة</div>
          </div>
          <div className="metric-box">
            <div className="metric-value">{bestStreak}</div>
            <div className="metric-label">أطول سلسلة</div>
          </div>
        </div>

        <div className="results-actions">
          <button
            id="play-again-btn"
            type="button"
            className="primary-btn"
            onClick={startGame}
          >
            العب مجدداً
          </button>
          <button
            id="back-to-lobby-btn"
            type="button"
            className="secondary-btn"
            onClick={() => setPhase('lobby')}
          >
            تغيير القسم والوقت
          </button>
        </div>

        {history.length > 0 && (
          <div>
            <h2 className="review-section-title">
              مراجعة الأسئلة ({history.length})
            </h2>
            <div className="review-list">
              {history.map((item, idx) => (
                <div
                  key={`${item.question.id}-${idx}`}
                  className={`review-item ${item.isCorrect ? 'is-correct' : 'is-wrong'}`}
                >
                  <div className="review-q">
                    {idx + 1}. {item.question.question}
                  </div>
                  <div className="review-ans">
                    إجابتك: <strong>{item.question.options[item.selectedIndex]}</strong>
                    {!item.isCorrect && (
                      <>
                        {' '}
                        | الإجابة الصحيحة:{' '}
                        <strong>{item.question.options[item.question.correctIndex]}</strong>
                      </>
                    )}
                  </div>
                  <div className="review-exp">{item.question.explanation}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <footer className="developer-footer">
          برمجة وتطوير: <strong>محمد رمضان</strong>
        </footer>
      </section>
    </main>
  );
}
