export const THEME_STORAGE_KEY = "chat-theme";

/** Runs before the first paint: saved choice first, then the system setting. */
export const THEME_SCRIPT = `(function(){var saved=null;try{saved=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}
var dark=saved==="dark"||(saved!=="light"&&!matchMedia("(prefers-color-scheme: light)").matches);
document.documentElement.classList.toggle("dark",dark)})()`;
