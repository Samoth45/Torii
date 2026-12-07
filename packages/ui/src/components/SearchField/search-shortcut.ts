// The `/` shortcut of the search (UI-04): it moves the focus to the search field, unless the user is
// typing somewhere (text field, editable content, combobox, input method composition), where the
// character is typed normally (CA1). No other global shortcut at the MVP. Pure, tested in Node.

/** The parts of a `keydown` event the shortcut reads. */
export type ShortcutEvent = Pick<
  KeyboardEvent,
  'key' | 'target' | 'altKey' | 'ctrlKey' | 'metaKey' | 'isComposing' | 'defaultPrevented'
>;

/** Input types that do not take text: a slash typed there means nothing. */
const NON_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** Whether a slash typed with this element focused would be text input. */
export function isTypingTarget(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) return false;
  const element = target as {
    tagName?: unknown;
    type?: unknown;
    isContentEditable?: unknown;
    role?: unknown;
    getAttribute?: (name: string) => string | null;
  };
  if (element.isContentEditable === true) return true;
  const role =
    typeof element.getAttribute === 'function' ? element.getAttribute('role') : element.role;
  if (role === 'textbox' || role === 'combobox' || role === 'searchbox') return true;
  switch (element.tagName) {
    case 'TEXTAREA':
    case 'SELECT':
      return true;
    case 'INPUT':
      return typeof element.type !== 'string' || !NON_TEXT_INPUTS.has(element.type.toLowerCase());
    default:
      return false;
  }
}

/** Whether this keydown should move the focus to the search field. */
export function shouldFocusSearch(event: ShortcutEvent): boolean {
  return (
    event.key === '/' &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.isComposing &&
    !event.defaultPrevented &&
    !isTypingTarget(event.target)
  );
}
