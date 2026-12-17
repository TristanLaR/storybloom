"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface OnboardingContextType {
  hasSeenOnboarding: boolean;
  currentStep: number;
  totalSteps: number;
  isOnboardingOpen: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipOnboarding: () => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
}

const OnboardingContext = createContext<OnboardingContextType | null>(null);

const ONBOARDING_KEY = "storybloom_onboarding_complete";
const TOTAL_STEPS = 5;
function hasSeenTour() {
  try {
    return !!localStorage.getItem(ONBOARDING_KEY);
  } catch {
    return true;
  }
}
function rememberTour(complete: boolean) {
  try {
    if (complete) localStorage.setItem(ONBOARDING_KEY, "true");
    else localStorage.removeItem(ONBOARDING_KEY);
  } catch {
    /* The tour still works when browser storage is blocked. */
  }
}

// Environment variable to force onboarding for testing
// Set NEXT_PUBLIC_FORCE_ONBOARDING=true in .env.local to always show onboarding
const FORCE_ONBOARDING = process.env.NEXT_PUBLIC_FORCE_ONBOARDING === "true";

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(true); // Default true to prevent flash
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  // A checkout return should take parents straight back to their book.
  const pathname = usePathname();
  useEffect(() => {
    if (pathname !== "/dashboard" && !FORCE_ONBOARDING) return;
    const frame = window.requestAnimationFrame(() => {
      if (FORCE_ONBOARDING || !hasSeenTour()) {
        setHasSeenOnboarding(false);
        setIsOnboardingOpen(true);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  const openOnboarding = () => {
    setCurrentStep(0);
    setIsOnboardingOpen(true);
  };

  const closeOnboarding = () => {
    setIsOnboardingOpen(false);
  };

  const nextStep = () => {
    if (currentStep < TOTAL_STEPS - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      completeOnboarding();
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const skipOnboarding = () => {
    completeOnboarding();
  };

  const completeOnboarding = () => {
    rememberTour(true);
    setHasSeenOnboarding(true);
    setIsOnboardingOpen(false);
  };

  const resetOnboarding = () => {
    rememberTour(false);
    setHasSeenOnboarding(false);
    setCurrentStep(0);
    setIsOnboardingOpen(true);
  };

  // Expose reset function globally in development for easy testing
  // Usage: window.resetOnboarding() in browser console
  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      (window as typeof window & { resetOnboarding?: () => void }).resetOnboarding = () => {
        rememberTour(false);
        setHasSeenOnboarding(false);
        setCurrentStep(0);
        setIsOnboardingOpen(true);
        console.log("Onboarding reset! Refresh the page to see it again.");
      };
    }
  }, []);

  return (
    <OnboardingContext.Provider
      value={{
        hasSeenOnboarding,
        currentStep,
        totalSteps: TOTAL_STEPS,
        isOnboardingOpen,
        openOnboarding,
        closeOnboarding,
        nextStep,
        prevStep,
        skipOnboarding,
        completeOnboarding,
        resetOnboarding,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error("useOnboarding must be used within an OnboardingProvider");
  }
  return context;
}
