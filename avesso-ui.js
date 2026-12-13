const UI_VERSION='20261003-ui2';
const POSTER_THEME_VERSION='20261003-rockstar1';
const NEON_THEME_VERSION='20261212-neon2';
const THEME_STORAGE_KEY='avesso-theme';
const THEME_GREEN='verde';
const THEME_PURPLE='roxo';
const THEME_NEON='neon';
const THEME_CYCLE=[THEME_GREEN,THEME_PURPLE,THEME_NEON];
const THEME_SHEETS={
  [THEME_PURPLE]:{key:'poster-rockstar',file:'poster-rockstar.css',version:POSTER_THEME_VERSION,dataset:'poster-rockstar'},
  [THEME_NEON]:{key:'tema-neon',file:'tema-neon.css',version:NEON_THEME_VERSION,dataset:'tema-neon'},
};

function getStoredTheme(){
  try{
    const stored=window.localStorage.getItem(THEME_STORAGE_KEY);
    return THEME_CYCLE.includes(stored)?stored:THEME_GREEN;
  }catch{
    return THEME_GREEN;
  }
}

function ensureUiStylesheet(key,file,version=UI_VERSION){
  let link=document.querySelector(`link[data-avesso-ui="${key}"]`);
  if(!link){
    link=document.createElement('link');
    link.rel='stylesheet';
    link.dataset.avessoUi=key;
  }
  const href=new URL(`${file}?v=${version}`,import.meta.url).href;
  if(link.href!==href)link.href=href;
  document.head.appendChild(link);
  return link;
}

ensureUiStylesheet('base','avesso-ui.css');


// Voltar ao verde REMOVE o <link> do tema em vez de só desabilitá-lo:
// no WebKit, desabilitar a folha nem sempre retira as regras aplicadas,
// e a remoção é determinística em todos os motores.
function removeThemeLinks(){
  Object.values(THEME_SHEETS).forEach(({key})=>{
    const link=document.querySelector(`link[data-avesso-ui="${key}"]`);
    if(link)link.remove();
  });
  delete document.documentElement.dataset.avessoTheme;
}

function setThemeSheetEnabled(theme){
  removeThemeLinks();
  const sheet=THEME_SHEETS[theme];
  if(!sheet)return null;
  const link=ensureUiStylesheet(sheet.key,sheet.file,sheet.version);
  document.documentElement.dataset.avessoTheme=sheet.dataset;
  return link;
}

function updateThemeToggleLabels(theme){
  document.querySelectorAll('[data-avesso-theme-toggle]').forEach((button)=>{
    // Botões com rótulo interno (ex.: linha "tema" do menu mobile) mantêm
    // o ícone: só o span do rótulo muda. Os demais trocam o texto direto.
    const label=button.querySelector('[data-avesso-theme-label]');
    if(label)label.textContent=`tema: ${theme}`;
    else button.textContent=`tema: ${theme}`;
  });
}

function setAvessoTheme(theme){
  const next=THEME_CYCLE.includes(theme)?theme:THEME_GREEN;
  try{
    window.localStorage.setItem(THEME_STORAGE_KEY,next);
  }catch{
    // Armazenamento indisponível: aplica só nesta sessão.
  }
  setThemeSheetEnabled(next);
  updateThemeToggleLabels(next);
  return next;
}

function getAvessoTheme(){
  return getStoredTheme();
}

function activateStoredTheme(){
  setThemeSheetEnabled(getStoredTheme());
}

function bindThemeToggleButtons(){
  document.querySelectorAll('[data-avesso-theme-toggle]').forEach((button)=>{
    // Guarda contra dupla vinculação (ex.: módulo avaliado duas vezes):
    // sem ela, um clique alternaria o tema duas vezes e voltaria ao mesmo.
    if(button.dataset.avessoThemeBound)return;
    button.dataset.avessoThemeBound='1';
    button.addEventListener('click',()=>{
      const cycle=THEME_CYCLE;
      setAvessoTheme(cycle[(cycle.indexOf(getStoredTheme())+1)%cycle.length]);
    });
  });
}

queueMicrotask(activateStoredTheme);
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',activateStoredTheme,{once:true});
}else{
  activateStoredTheme();
}

bindThemeToggleButtons();
updateThemeToggleLabels(getStoredTheme());

// Re-vinculação idempotente para botões de tema criados depois do carregamento
// (ex.: o botão da barra de comando do desktop e a linha do menu mobile):
// o guarda data-avesso-theme-bound impede dupla vinculação.
window.avessoBindThemeToggles=bindThemeToggleButtons;
window.setAvessoTheme=setAvessoTheme;
window.getAvessoTheme=getAvessoTheme;

document.documentElement.dataset.avessoUi=UI_VERSION;
