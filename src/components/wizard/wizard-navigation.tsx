"use client";

import { Button } from "@/components/ui/button";
import { useWizard } from "./wizard-context";

export function WizardNavigation() {
  const { nextStep, prevStep, canGoNext, canGoPrev, isFirstStep, isLastStep } =
    useWizard();

  return (
    <div className="flex justify-between items-center pt-6 border-t border-gray-100">
      {/* Back Button */}
      <Button
        variant="outline"
        onClick={prevStep}
        disabled={!canGoPrev}
        className={isFirstStep ? "invisible" : ""}
        size="lg"
      >
        <svg
          className="w-5 h-5 mr-2"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 19l-7-7 7-7"
          />
        </svg>
        Back
      </Button>

      {/* Progress indicator in the middle */}
      <div className="hidden sm:flex items-center gap-2 text-sm text-gray-500">
        <span className="animate-pulse">✨</span>
        <span>Creating something magical</span>
        <span className="animate-pulse">✨</span>
      </div>

      {/* Next/Submit Button */}
      {!isLastStep && (
        <Button
          variant="primary"
          onClick={nextStep}
          disabled={!canGoNext}
          size="lg"
        >
          Continue
          <svg
            className="w-5 h-5 ml-2"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5l7 7-7 7"
            />
          </svg>
        </Button>
      )}
    </div>
  );
}
