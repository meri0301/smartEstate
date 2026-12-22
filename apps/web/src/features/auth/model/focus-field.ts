/** Moves focus to the first field that needs attention, by input name. */
export function focusField(form: HTMLFormElement, name: string | undefined): void {
  if (name !== undefined) {
    form.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.focus();
  }
}
