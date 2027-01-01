/**
 * Applies persisted theme + accent before first paint so there is no flash.
 * Reads the same localStorage payload that the Zustand persist middleware writes.
 */
const SCRIPT = `(function(){try{
var raw=localStorage.getItem('vpnshare.settings');
var st=(raw?JSON.parse(raw):{}).state||{};
var theme=st.theme||'system';
var dark=theme==='dark'||(theme==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
var el=document.documentElement;
el.classList.toggle('dark',!!dark);
el.dataset.accent=st.accent||'violet';
}catch(e){document.documentElement.dataset.accent='violet';}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
