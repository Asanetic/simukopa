// A business's two colours: saved in localStorage at login. The colours become the CSS
// variables --btn-bg, --btn-second and --btn-txt, which appConfigs/mosyTheme.jsx reads. Blank = the app default.
const HEX = /^#[0-9a-fA-F]{6}$/;
export const BRAND_EVENT = 'brand-change';
const key = (prefix) => `${prefix}_company_theme`;

const brightness = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000;
};
// dark text on pale colours, white otherwise (buttons are a gradient from the first colour to the second)
export const textOn = (first, second) => ((brightness(first) + brightness(second || first)) / 2 > 165 ? '#111827' : '#ffffff');

const clean = (theme) => ({
  primary_color: HEX.test(theme?.primary_color || '') ? theme.primary_color : '',
  secondary_color: HEX.test(theme?.secondary_color || '') ? theme.secondary_color : '',
});

export function readCompanyTheme(prefix) {
  try { return clean(JSON.parse(localStorage.getItem(key(prefix)) || 'null')); } catch { return clean(null); }
}

export function applyCompanyTheme(theme) {
  if (typeof document === 'undefined') return;
  const { primary_color: first, secondary_color: second } = clean(theme);
  const style = document.documentElement.style;
  const set = (name, value) => {
    if (style.getPropertyValue(name) === value) return; // unchanged: do not wake the observer again
    if (value) style.setProperty(name, value); else style.removeProperty(name);
  };
  set('--btn-bg', first);
  set('--btn-second', second || first);
  set('--btn-txt', first ? textOn(first, second) : '');
}

export function saveCompanyTheme(prefix, theme) {
  try {
    const next = clean(theme);
    if (Object.values(next).some(Boolean)) localStorage.setItem(key(prefix), JSON.stringify(next));
    else localStorage.removeItem(key(prefix));
    applyCompanyTheme(next);
    window.dispatchEvent(new Event(BRAND_EVENT));
  } catch { /* storage blocked: the default colours stay */ }
}

// Runs before first paint (see css/mosyUi.js) so the default colours do not flash.
export const companyThemeBootScript = (prefix) => `try{var t=JSON.parse(localStorage.getItem('${key(prefix)}')||'null'),h=/^#[0-9a-fA-F]{6}$/;
if(t&&h.test(t.primary_color)){var s=h.test(t.secondary_color)?t.secondary_color:t.primary_color,r=document.documentElement.style,
b=function(c){return(parseInt(c.slice(1,3),16)*299+parseInt(c.slice(3,5),16)*587+parseInt(c.slice(5,7),16)*114)/1000};
r.setProperty('--btn-bg',t.primary_color);r.setProperty('--btn-second',s);r.setProperty('--btn-txt',(b(t.primary_color)+b(s))/2>165?'#111827':'#ffffff');}}catch(e){}`;
