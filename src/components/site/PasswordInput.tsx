import { useId, useState, type InputHTMLAttributes, type Ref } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> & {
  /** The field's label (shown above it, as for the other fields). */
  label: string;
  inputRef?: Ref<HTMLInputElement>;
};

/**
 * A password field with a 👁 button inside it: one press shows the password, the next hides it
 * again. Each field has its own button. The field looks like the other fields of the form.
 */
export function PasswordInput({ label, className, inputRef, ...rest }: Props) {
  const id = useId();
  const labelId = `${id}-label`;
  const [visible, setVisible] = useState(false);
  return (
    <label className="block space-y-2 text-sm text-foreground" htmlFor={id}>
      <span id={labelId}>{label}</span>
      <span className="relative block">
        <input {...rest} id={id} ref={inputRef} aria-labelledby={labelId} type={visible ? "text" : "password"} className={cn(className, "pl-11")} />
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? `إخفاء ${label}` : `إظهار ${label}`}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 left-0 grid w-11 place-items-center rounded-l-lg text-muted-foreground transition hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          {visible ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </span>
    </label>
  );
}
