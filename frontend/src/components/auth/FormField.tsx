import { useId, type ReactElement, type ReactNode } from "react";

import { Label } from "@/components/ui/label";

type FieldControlProps = {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
};

type FormFieldProps = {
  label: string;
  error?: string;
  /** Renders the input, wired to the label and the error text. */
  children: (control: FieldControlProps) => ReactElement;
  labelAction?: ReactNode;
};

export function FormField({
  label,
  error,
  children,
  labelAction,
}: FormFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? errorId : undefined,
      })}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
