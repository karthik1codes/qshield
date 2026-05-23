import { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLElement> {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  padding?: "sm" | "md" | "lg";
}

export default function Card({
  title,
  subtitle,
  action,
  padding = "md",
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <article className={`card card--${padding} ${className}`.trim()} {...props}>
      {(title || action) && (
        <header className="card__header">
          <div>
            {title && <h3 className="card__title">{title}</h3>}
            {subtitle && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="card__body">{children}</div>
    </article>
  );
}
