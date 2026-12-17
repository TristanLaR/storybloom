import { forwardRef, useId, InputHTMLAttributes, useState } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  showPasswordToggle?: boolean;
  leftIcon?: React.ReactNode;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, type, showPasswordToggle, leftIcon, disabled, ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false);

    const inputType =
      type === "password" && showPasswordToggle ? (showPassword ? "text" : "password") : type;

    const generatedId = useId();
    const id = props.id ?? generatedId;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={id}
            className={cn(
              "block text-base font-extrabold mb-1.5",
              error ? "text-red-600" : "text-ink",
              disabled && "text-gray-400",
            )}
          >
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">{leftIcon}</div>
          )}

          <input
            ref={ref}
            id={id}
            aria-invalid={!!error}
            aria-describedby={error || hint ? id + "-note" : undefined}
            type={inputType}
            disabled={disabled}
            className={cn(
              "w-full h-[3.15rem] px-4 rounded-lg",
              "bg-white text-ink",
              "border transition-colors duration-150",
              "placeholder:text-[#657889]",
              "text-base",
              "focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500",
              !error && "border-[#afbfcb] hover:border-[#8099a9]",
              error && "border-red-400 focus:ring-red-500/20 focus:border-red-500",
              disabled && "opacity-50 cursor-not-allowed bg-gray-50",
              leftIcon && "pl-10",
              showPasswordToggle && type === "password" && "pr-10",
              className,
            )}
            {...props}
          />

          {showPasswordToggle && type === "password" && (
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-body hover:text-gray-600 transition-colors"
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                  />
                </svg>
              ) : (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              )}
            </button>
          )}
        </div>

        {(error || hint) && (
          <p
            id={id + "-note"}
            role={error ? "alert" : undefined}
            className={cn("mt-1.5 text-sm font-semibold", error ? "text-red-600" : "text-body")}
          >
            {error || hint}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = "Input";

// Textarea component
export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, hint, disabled, ...props }, ref) => {
    const generatedId = useId();
    const id = props.id ?? generatedId;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={id}
            className={cn(
              "block text-base font-extrabold mb-1.5",
              error ? "text-red-600" : "text-ink",
              disabled && "text-gray-400",
            )}
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || hint ? id + "-note" : undefined}
          disabled={disabled}
          className={cn(
            "w-full px-3 py-2.5 rounded-lg",
            "bg-white text-ink",
            "border transition-colors duration-150",
            "placeholder:text-[#657889]",
            "text-base resize-y",
            "focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500",
            !error && "border-[#afbfcb] hover:border-[#8099a9]",
            error && "border-red-400 focus:ring-red-500/20 focus:border-red-500",
            disabled && "opacity-50 cursor-not-allowed bg-gray-50",
            className,
          )}
          {...props}
        />

        {(error || hint) && (
          <p
            id={id + "-note"}
            role={error ? "alert" : undefined}
            className={cn("mt-1.5 text-sm font-semibold", error ? "text-red-600" : "text-body")}
          >
            {error || hint}
          </p>
        )}
      </div>
    );
  },
);

Textarea.displayName = "Textarea";

export { Input, Textarea };
