import { forwardRef, ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import paint from "./painted-button.module.css";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = "primary", size = "md", isLoading = false, disabled, children, ...props },
    ref,
  ) => {
    const baseStyles = cn(
      "inline-flex items-center justify-center gap-2 font-extrabold leading-tight",
      "focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-leaf",
      "disabled:opacity-50 disabled:cursor-not-allowed",
    );
    const variants = {
      primary: paint.primary,
      secondary: paint.secondary,
      outline: paint.secondary,
      ghost: "rounded-xl transition text-body enabled:hover:bg-[#f3ebde] enabled:hover:text-ink",
      danger: "rounded-xl transition bg-[#b42e1c] text-white enabled:hover:bg-[#992616]",
    };
    const sizes = {
      sm: "min-h-11 px-4 py-2 text-sm",
      md: "min-h-12 px-6 py-2.5 text-base",
      lg: "min-h-14 px-6 py-3 text-lg",
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <svg
              className="animate-spin h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>Loading…</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);

Button.displayName = "Button";

export { Button };
