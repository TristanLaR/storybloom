"use client";

import { ReactNode } from "react";
import { WizardProvider, useWizard } from "./wizard-context";
import { StepIndicator } from "./step-indicator";
import { WizardNavigation } from "./wizard-navigation";

interface WizardContainerProps {
  children: ReactNode;
}

function WizardContent({ children }: { children: ReactNode }) {
  const { currentStep, stepLabels } = useWizard();

  const stepEmojis: Record<string, string> = {
    theme: "✨",
    style: "🎨",
    characters: "👤",
    title: "📝",
    setting: "🏰",
    review: "📖",
  };

  return (
    <div className="space-y-6">
      {/* Step Indicator */}
      <StepIndicator />

      {/* Step Header */}
      <div className="text-center">
        <span className="text-3xl mb-2 block">{stepEmojis[currentStep] || "✨"}</span>
        <h2 className="text-display text-2xl text-gray-900">
          {stepLabels[currentStep]}
        </h2>
      </div>

      {/* Step Content */}
      <div className="card p-6">
        {children}
      </div>

      {/* Navigation */}
      <WizardNavigation />
    </div>
  );
}

export function WizardContainer({ children }: WizardContainerProps) {
  return (
    <WizardProvider>
      <WizardContent>{children}</WizardContent>
    </WizardProvider>
  );
}
