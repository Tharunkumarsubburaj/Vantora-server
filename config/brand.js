// Brand palette used by server-rendered PDFs. PDFs cannot read CSS variables,
// so this is the single server-side source of truth. Keep in sync with client/src/styles/themes.css.
module.exports = {
  black: '#000000',
  purple: '#AC58E9',
  white: '#FFFFFF',
  surface: '#F8F7FA',
  text: '#111111',
  muted: '#737373',
  border: '#E5E5E5',
  success: '#16A34A',
  danger: '#DC2626',
};
