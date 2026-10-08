# Patient fields

Use `TextField` for labelled single-line and multiline forms. It owns label/help IDs,
error accessibility and the password reveal button; native values, refs and events remain available.

All field geometry lives in `src/styles/fields.css`: every field is 48px high (the `size` prop no longer
changes height), 16px input text, 8px corners, 8px label/help gaps and a 2px focus outline.
Multiline form fields start at 96px; composers keep their existing auto-growth.

Legacy Plasmic controls opt into `patient-field-control` without changing their state
bindings or named overrides. Integrated search, composer and amount controls use
`patient-field-surface` on the shell and `patient-field-embedded` on the control so
the shell owns the focus outline. Absolute left icons use `data-field-affix="left"`.
OTP uses `patient-field-code` on the group; the hidden SMS autofill input is excluded.

Colors belong to the surface. Keep existing background, text and border colors;
override `--patient-field-focus` and `--patient-field-error` on the surface when needed.
Do not override geometry with per-page padding, text sizes or corner classes.
Checkbox, radio, file, range and hidden inputs are separate controls.
