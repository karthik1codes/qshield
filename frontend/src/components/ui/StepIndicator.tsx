export interface Step {
  id: string;
  label: string;
  description?: string;
}

export default function StepIndicator({
  steps,
  currentIndex,
}: {
  steps: Step[];
  currentIndex: number;
}) {
  return (
    <ol className="steps" aria-label="Progress">
      {steps.map((step, i) => {
        const state =
          i < currentIndex ? "done" : i === currentIndex ? "active" : "pending";
        return (
          <li key={step.id} className={`steps__item steps__item--${state}`}>
            <span className="steps__marker">{i < currentIndex ? "✓" : i + 1}</span>
            <div className="steps__text">
              <span className="steps__label">{step.label}</span>
              {step.description && (
                <span className="steps__desc">{step.description}</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
