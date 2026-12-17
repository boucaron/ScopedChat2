// Menu model -- reused from NoteNode's menu-bar model (`src/models/MenuModel.ts` there,
// re-read 17 Dec 2026: `MenuCommand` at :9, `MenuItem` at :11-46, `MenuGroup` at :48-52).
// Same shape, same field meanings, minus the one field this renderer consumes nothing from:
//
// `icon` stays. NoteNode's icons are Material Icons ligature names and this app already
// renders such names through the globally registered q-icon (src/main.ts) over the vendored
// font (public/material-icons.css + public/web-font/).
//
// `tooltip` is dropped. NoteNode renders it in a <q-tooltip> that this app's jsdom mount
// cannot resolve (src/test.setup.ts installs Quasar with 0 components), and 0 row here has
// a hint text yet -- NoteNode itself carries 0 keyboard key on any row (its Alt layer lives
// in useShortcuts.ts, beside the model, not in it). Adding `tooltip` back is a change for
// its own ask, the day a row earns a hint.
//
// `disable` is NoteNode's grey-out (its ask 29: "disabled and still there, not removed from
// the list"), and it stays a THUNK evaluated when the row renders, not a boolean frozen at
// build time. 0 row of slice 1 carries one -- the selection state a thunk would read is not
// wired here yet.
//
// `items` is NoteNode's submenu rule (its P8 row R8.3): a parent carries `items` and no
// `command`, a leaf carries a `command` and no `items`. Slice 1 draws 0 submenu; the field
// is present so slice 2 (the language rows under View) extends the DATA and not the model.

export type MenuCommand = () => void;

export interface MenuItem {
  label: string;
  /** A Material Icons ligature name, rendered through q-icon. */
  icon: string;
  /** Absent means "the entry is shown but does nothing" -- a decision, not an accident. */
  command?: MenuCommand;
  /** Asked when the row renders; true draws the row dark and presses none. */
  disable?: () => boolean;
  /** Present means THIS ENTRY IS AN OPENING, not a press: it opens the list below it. */
  items?: MenuItem[];
}

export interface MenuGroup {
  label: string;
  icon: string;
  items: MenuItem[];
}
