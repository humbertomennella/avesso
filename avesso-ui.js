const UI_VERSION='20261213-ilha1';
const POSTER_THEME_VERSION='20261003-rockstar1';
const NEON_THEME_VERSION='20261213-neon4';
const THEME_STORAGE_KEY='avesso-theme';
const THEME_GREEN='verde';
const THEME_PURPLE='roxo';
const THEME_NEON='neon';
const THEME_CYCLE=[THEME_GREEN,THEME_PURPLE,THEME_NEON];
// Nomes do mundo para cada tema (ilha de temas, pedido 13/12/2026):
// o usuário escolhe pelo nome, não gira no escuro.
const THEME_INFO={
  [THEME_GREEN]:{name:'SISTEMA VIVO',desc:'o verde original do núcleo',swatch:'linear-gradient(135deg,#d8ff3e,#22d9ee)'},
  [THEME_PURPLE]:{name:'ARQUIVO MORTO',desc:'roxo de pôster esquecido',swatch:'linear-gradient(135deg,#ff2dbd,#9b7cff)'},
  [THEME_NEON]:{name:'ESTAÇÃO PIRATA',desc:'pixel rosa/roxo, sinal roubado',swatch:'linear-gradient(135deg,#ff2e9e,#a855f7)'},
};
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
    button.setAttribute('aria-label',`Escolher tema (atual: ${THEME_INFO[theme]?.name||theme})`);
    button.title=`Tema: ${THEME_INFO[theme]?.name||theme} — clique para escolher`;
    button.setAttribute('aria-haspopup','true');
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


// Ilha de temas: painel flutuante que abre no botão ◐ com os nomes dos
// temas, prévia de cor e o ativo marcado. Clicar aplica e lembra;
// fecha fora/Esc; foco entra na ilha e volta ao botão.
let themeIsland=null;
let themeIslandAnchor=null;
function closeThemeIsland(restoreFocus=true){
  if(!themeIsland)return;
  themeIsland.remove();
  themeIsland=null;
  document.removeEventListener('pointerdown',onThemeIslandOutside,true);
  document.removeEventListener('keydown',onThemeIslandKey,true);
  if(themeIslandAnchor){
    themeIslandAnchor.setAttribute('aria-expanded','false');
    if(restoreFocus)themeIslandAnchor.focus?.();
  }
  themeIslandAnchor=null;
}
function onThemeIslandOutside(event){
  if(themeIsland&&!themeIsland.contains(event.target)&&event.target!==themeIslandAnchor&&!themeIslandAnchor?.contains(event.target))closeThemeIsland(false);
}
function onThemeIslandKey(event){
  if(event.key==='Escape'){event.preventDefault();closeThemeIsland();}
}
function openThemeIsland(anchor){
  if(themeIsland&&themeIslandAnchor===anchor){closeThemeIsland();return;}
  closeThemeIsland(false);
  const current=getStoredTheme();
  const island=document.createElement('div');
  island.className='avesso-theme-island';
  island.setAttribute('role','menu');
  island.setAttribute('aria-label','Escolher tema do AVESSO');
  island.innerHTML=`<div class="avesso-theme-island-head">TEMA // ESCOLHA O SINAL</div>`+
    THEME_CYCLE.map((theme)=>{
      const info=THEME_INFO[theme];
      const active=theme===current;
      return `<button type="button" role="menuitemradio" aria-checked="${active}" class="avesso-theme-option${active?' active':''}" data-avesso-theme-option="${theme}">
        <i class="avesso-theme-swatch" style="background:${info.swatch}" aria-hidden="true"></i>
        <span class="avesso-theme-option-text"><b>${info.name}</b><small>${info.desc}</small></span>
        <span class="avesso-theme-check" aria-hidden="true">${active?'● no ar':''}</span>
      </button>`;
    }).join('');
  document.body.appendChild(island);
  themeIsland=island;
  themeIslandAnchor=anchor;
  anchor.setAttribute('aria-expanded','true');
  // Posição: abaixo do botão, presa às bordas da tela (mobile e desktop).
  const rect=anchor.getBoundingClientRect();
  const width=Math.min(300,window.innerWidth-24);
  island.style.width=`${width}px`;
  const left=Math.max(12,Math.min(rect.right-width,window.innerWidth-width-12));
  const below=rect.bottom+10;
  const fitsBelow=below+island.offsetHeight<window.innerHeight-12;
  island.style.left=`${left}px`;
  island.style.top=`${fitsBelow?below:Math.max(12,rect.top-island.offsetHeight-10)}px`;
  island.querySelectorAll('[data-avesso-theme-option]').forEach((option)=>{
    option.addEventListener('click',()=>{
      setAvessoTheme(option.dataset.avessoThemeOption);
      closeThemeIsland();
    });
  });
  document.addEventListener('pointerdown',onThemeIslandOutside,true);
  document.addEventListener('keydown',onThemeIslandKey,true);
  (island.querySelector('.avesso-theme-option.active')||island.querySelector('.avesso-theme-option'))?.focus();
}

function bindThemeToggleButtons(){
  document.querySelectorAll('[data-avesso-theme-toggle]').forEach((button)=>{
    // Guarda contra dupla vinculação (ex.: módulo avaliado duas vezes):
    // sem ela, um clique alternaria o tema duas vezes e voltaria ao mesmo.
    if(button.dataset.avessoThemeBound)return;
    button.dataset.avessoThemeBound='1';
    button.addEventListener('click',(event)=>{
      // Shift+clique mantém o giro rápido antigo; clique normal abre a ilha.
      if(event.shiftKey){
        const cycle=THEME_CYCLE;
        setAvessoTheme(cycle[(cycle.indexOf(getStoredTheme())+1)%cycle.length]);
        return;
      }
      openThemeIsland(button);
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
