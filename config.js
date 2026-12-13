import './runtime-hotfix.js';
import './story-media-compat.js';
import './avesso-ui.js';
import './polish.js';
import './release-controller.js';

export const SUPABASE_URL = 'https://uibhdikfgjnzljhuflxx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_nME0uwUxx1egQflDxtjGoA_j4MIDb7h';

// Carregado de forma assincrona depois que este modulo termina de avaliar,
// evitando ciclos de importacao e mantendo a economia shadow fora do caminho critico.
// Mobile leve (13/12/2026): economia shadow é heartbeat de fundo, não
// precisa disputar a abertura do feed. Entra em idle, com teto.
const loadEconomy=()=>import('./economy-shadow.js').catch(error=>console.debug('AVESSO economia shadow não carregou',error?.message||error));
if(window.requestIdleCallback)requestIdleCallback(loadEconomy,{timeout:8000});
else setTimeout(loadEconomy,4000);
