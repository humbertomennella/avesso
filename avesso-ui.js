const UI_VERSION='20261003-ui2';
const POSTER_THEME_VERSION='20261003-rockstar1';
const THEME_STORAGE_KEY='avesso-theme';
const THEME_GREEN='verde';
const THEME_PURPLE='roxo';

function getStoredTheme(){
  try{
    return window.localStorage.getItem(THEME_STORAGE_KEY)===THEME_PURPLE?THEME_PURPLE:THEME_GREEN;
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

function getPosterRockstarLink(){
  return document.querySelector('link[data-avesso-ui="poster-rockstar"]');
}

// Voltar ao verde REMOVE o <link> do rockstar em vez de só desabilitá-lo:
// no WebKit, desabilitar a folha nem sempre retira as regras aplicadas,
// e a remoção é determinística em todos os motores.
function removePosterRockstarLink(){
  const link=getPosterRockstarLink();
  if(link)link.remove();
  delete document.documentElement.dataset.avessoTheme;
}

function setPosterRockstarEnabled(enabled){
  if(!enabled){
    removePosterRockstarLink();
    return null;
  }
  const link=ensureUiStylesheet('poster-rockstar','poster-rockstar.css',POSTER_THEME_VERSION);
  document.documentElement.dataset.avessoTheme='poster-rockstar';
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
  const next=theme===THEME_PURPLE?THEME_PURPLE:THEME_GREEN;
  try{
    window.localStorage.setItem(THEME_STORAGE_KEY,next);
  }catch{
    // Armazenamento indisponível: aplica só nesta sessão.
  }
  setPosterRockstarEnabled(next===THEME_PURPLE);
  updateThemeToggleLabels(next);
  return next;
}

function getAvessoTheme(){
  return getStoredTheme();
}

function activatePosterRockstarTheme(){
  if(getStoredTheme()!==THEME_PURPLE)return;
  setPosterRockstarEnabled(true);
}

function bindThemeToggleButtons(){
  document.querySelectorAll('[data-avesso-theme-toggle]').forEach((button)=>{
    // Guarda contra dupla vinculação (ex.: módulo avaliado duas vezes):
    // sem ela, um clique alternaria o tema duas vezes e voltaria ao mesmo.
    if(button.dataset.avessoThemeBound)return;
    button.dataset.avessoThemeBound='1';
    button.addEventListener('click',()=>{
      setAvessoTheme(getStoredTheme()===THEME_PURPLE?THEME_GREEN:THEME_PURPLE);
    });
  });
}

queueMicrotask(activatePosterRockstarTheme);
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',activatePosterRockstarTheme,{once:true});
}else{
  activatePosterRockstarTheme();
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
