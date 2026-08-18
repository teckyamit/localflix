import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, ArrowLeft, Play, Pause, X, CheckCircle, Sparkles } from 'lucide-react';
import { useOnboardingStore } from '../../stores/useOnboardingStore';
import Confetti from './Confetti';

export default function SpotlightOverlay() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    isTourActive,
    currentStepIndex,
    isPaused,
    nextStep,
    prevStep,
    pauseTour,
    resumeTour,
    skipTour,
    finishTour,
    restartTour,
    getCurrentStep,
  } = useOnboardingStore();

  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [actionDone, setActionDone] = useState(false);

  const step = getCurrentStep();

  // Automatic routing to target step route
  useEffect(() => {
    if (isTourActive && step?.route && location.pathname !== step.route) {
      navigate(step.route);
    }
  }, [isTourActive, step, location.pathname, navigate]);

  // Target element bounding box position calculation
  const updateTargetRect = useCallback(() => {
    if (!step || step.targetSelector === 'none') {
      setTargetRect(null);
      return;
    }

    const el = document.querySelector(step.targetSelector);
    if (el) {
      const rect = el.getBoundingClientRect();
      setTargetRect(rect);
    } else {
      setTargetRect(null);
    }
  }, [step]);

  useEffect(() => {
    if (!isTourActive) return;

    setActionDone(false);
    updateTargetRect();

    const interval = setInterval(updateTargetRect, 250);
    window.addEventListener('resize', updateTargetRect);
    window.addEventListener('scroll', updateTargetRect, true);

    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', updateTargetRect);
      window.removeEventListener('scroll', updateTargetRect, true);
    };
  }, [isTourActive, currentStepIndex, updateTargetRect]);

  // Interactive Action Listener (detect user interactions to advance)
  useEffect(() => {
    if (!isTourActive || !step || step.targetSelector === 'none') {
      return () => {};
    }

    const el = document.querySelector(step.targetSelector);

    // Keyboard Space shortcut listener for Step 12
    if (step.requiredAction === 'press-space') {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          setActionDone(true);
          setTimeout(() => nextStep(), 400);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }

    if (!el) {
      return () => {};
    }

    if (step.requiredAction === 'click' || step.requiredAction === 'click-favorite') {
      const handleClick = () => {
        setActionDone(true);
        setTimeout(() => nextStep(), 350);
      };
      el.addEventListener('click', handleClick);
      return () => el.removeEventListener('click', handleClick);
    }

    if (step.requiredAction === 'right-click') {
      const handleContextMenu = () => {
        setActionDone(true);
        setTimeout(() => nextStep(), 450);
      };
      el.addEventListener('contextmenu', handleContextMenu);
      return () => el.removeEventListener('contextmenu', handleContextMenu);
    }

    if (step.requiredAction === 'type' && step.targetValue) {
      const handleInput = (e: Event) => {
        const val = (e.target as HTMLInputElement).value;
        if (val.toLowerCase().includes(step.targetValue!.toLowerCase())) {
          setActionDone(true);
          setTimeout(() => nextStep(), 500);
        }
      };
      el.addEventListener('input', handleInput);
      return () => el.removeEventListener('input', handleInput);
    }

    return () => {};
  }, [isTourActive, step, nextStep]);

  if (!isTourActive || !step) return null;

  const totalSteps = 14;

  // STEP 14: YOU'RE READY CELEBRATION
  if (step.id === 14) {
    return (
      <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xl flex items-center justify-center p-4 animate-fade-in select-none">
        <Confetti />
        <div className="w-full max-w-xl bg-zinc-950 border border-zinc-800 rounded-3xl p-8 sm:p-10 shadow-2xl space-y-6 text-center relative z-10">
          <div className="w-20 h-20 bg-gradient-to-br from-red-600 to-red-800 rounded-3xl mx-auto flex items-center justify-center p-4 shadow-2xl shadow-red-600/30 ring-4 ring-red-600/20">
            <Sparkles className="w-10 h-10 text-white" />
          </div>

          <div className="space-y-2">
            <h2 className="text-3xl font-black font-outfit text-white tracking-tight">
              🎉 Your Media Center is Ready!
            </h2>
            <p className="text-zinc-400 text-xs max-w-md mx-auto leading-relaxed">
              All system modules and interactive features have been successfully configured and enabled.
            </p>
          </div>

          {/* Features Enabled summary list */}
          <div className="grid grid-cols-2 gap-2 text-left text-xs bg-zinc-900/60 border border-zinc-850 p-4 rounded-2xl">
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Folder Scanning
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Custom Playlists
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Favorite Bookmarks
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Auto Resume
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Regex Search
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Telemetry Charts
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> Custom Tags
            </span>
            <span className="flex items-center gap-2 text-zinc-300">
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" /> SQLite Persistence
            </span>
          </div>

          {/* Final Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => {
                finishTour();
                navigate('/library');
              }}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-6 py-3.5 rounded-xl transition-all flex items-center gap-2 shadow-xl hover:scale-105"
            >
              Go to Library <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={restartTour}
              className="bg-zinc-900 hover:bg-zinc-850 text-zinc-300 border border-zinc-800 font-semibold text-xs px-4 py-3.5 rounded-xl transition-all"
            >
              Restart Tutorial
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Calculate Coachmark Card Floating Position
  let dialogStyle: React.CSSProperties = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  };

  if (targetRect) {
    const spaceBelow = window.innerHeight - targetRect.bottom;
    const spaceRight = window.innerWidth - targetRect.right;

    if (spaceBelow > 240) {
      dialogStyle = {
        top: `${targetRect.bottom + 16}px`,
        left: `${Math.max(20, Math.min(window.innerWidth - 380, targetRect.left))}px`,
      };
    } else if (targetRect.top > 240) {
      dialogStyle = {
        bottom: `${window.innerHeight - targetRect.top + 16}px`,
        left: `${Math.max(20, Math.min(window.innerWidth - 380, targetRect.left))}px`,
      };
    } else if (spaceRight > 380) {
      dialogStyle = {
        top: `${Math.max(20, targetRect.top)}px`,
        left: `${targetRect.right + 16}px`,
      };
    }
  }

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none select-none">
      {/* Darkened backdrop with SVG cutout spotlight */}
      <svg className="w-full h-full absolute inset-0 pointer-events-auto">
        <defs>
          <mask id="spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left - 6}
                y={targetRect.top - 6}
                width={targetRect.width + 12}
                height={targetRect.height + 12}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>

        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(0, 0, 0, 0.82)"
          mask="url(#spotlight-mask)"
          onClick={() => {
            if (isPaused) resumeTour();
          }}
        />
      </svg>

      {/* Target Element Glowing Spotlight Border */}
      {targetRect && (
        <div
          className="absolute pointer-events-none rounded-2xl border-2 border-red-500/80 shadow-[0_0_30px_rgba(229,9,20,0.6)] animate-pulse transition-all duration-300"
          style={{
            top: `${targetRect.top - 6}px`,
            left: `${targetRect.left - 6}px`,
            width: `${targetRect.width + 12}px`,
            height: `${targetRect.height + 12}px`,
          }}
        />
      )}

      {/* Coachmark Dialog Card */}
      <div
        className="fixed pointer-events-auto z-[80] w-[360px] bg-zinc-950 border border-zinc-800 rounded-3xl p-5 shadow-2xl space-y-4 animate-fade-in backdrop-blur-md"
        style={dialogStyle}
      >
        {/* Step Header */}
        <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
          <div className="flex items-center gap-2">
            <span className="bg-red-600/20 text-red-500 border border-red-500/20 font-bold text-[10px] px-2 py-0.5 rounded-full font-mono">
              Step {step.id} of {totalSteps}
            </span>
            <span className="text-xs font-semibold text-zinc-400 font-outfit">{step.subtitle}</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={isPaused ? resumeTour : pauseTour}
              className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-850"
              title={isPaused ? 'Resume Tour' : 'Pause Tour'}
            >
              {isPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={skipTour}
              className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-850"
              title="Skip Tour"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Step Description */}
        <div className="space-y-1.5">
          <h3 className="text-base font-extrabold font-outfit text-white tracking-tight">{step.title}</h3>
          <p className="text-zinc-400 text-xs leading-relaxed">{step.description}</p>
        </div>

        {/* Required User Action Badge */}
        <div
          className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs transition-colors ${
            actionDone
              ? 'bg-emerald-600/10 border-emerald-500/30 text-emerald-400'
              : 'bg-zinc-900 border-zinc-850 text-zinc-300'
          }`}
        >
          {actionDone ? (
            <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-red-500 animate-spin shrink-0" />
          )}
          <span className="font-medium">{actionDone ? 'Action Complete! Advancing...' : step.actionPrompt}</span>
        </div>

        {/* Footer Navigation controls */}
        <div className="flex items-center justify-between pt-1">
          <button
            onClick={prevStep}
            disabled={currentStepIndex === 0}
            className="text-xs font-medium text-zinc-400 hover:text-white disabled:opacity-30 flex items-center gap-1 px-2 py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Prev
          </button>

          <div className="flex items-center gap-2">
            <button onClick={skipTour} className="text-xs text-zinc-500 hover:text-zinc-300 px-2 py-1">
              Skip
            </button>

            <button
              onClick={nextStep}
              className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all flex items-center gap-1 shadow-lg"
            >
              Next <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
