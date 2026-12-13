/* PRAÇA VIVA — o NPC recebe quem chega: toque nele e ele reage;
   no silêncio, ele puxa assunto no balão (sem custo de IA). */
(function(){
  var lines=[
    '“Oi! Você chegou. A praça estava te esperando — eu sempre espero.”',
    '“Senta aí. Banco da praça não cobra aluguel, só conversa.”',
    '“Viu quem tá por aqui? Toca num nome ali em cima e conhece a pessoa.”',
    '“Eu já fui figurante. Hoje a praça é minha — e de quem chega.”',
    '“Se ficar quieto demais, eu puxo assunto. É meu trabalho agora.”',
    '“Amizade aqui começa com um oi. O resto o roteiro inventa.”'
  ];
  var i=0,lastTalk=0;
  function stage(){return document.getElementById('npc-stage');}
  function speech(){return document.getElementById('npc-speech');}
  document.addEventListener('click',function(e){
    var s=e.target.closest&&e.target.closest('#npc-stage');
    if(!s)return;
    s.classList.remove('npc-wave');void s.offsetWidth;s.classList.add('npc-wave');
    var sp=speech();if(sp){i=(i+1)%lines.length;sp.innerHTML=lines[i]+'<small>• avisos do dono</small>';lastTalk=Date.now();}
  });
  document.addEventListener('keydown',function(e){
    if((e.key==='Enter'||e.key===' ')&&document.activeElement&&document.activeElement.id==='npc-stage'){
      e.preventDefault();document.activeElement.click();
    }
  });
  setInterval(function(){
    var s=stage(),sp=speech();
    if(!s||!sp||document.hidden)return;
    if(s.classList.contains('npc-talking'))return;
    if(Date.now()-lastTalk<45000)return;
    i=(i+1)%lines.length;sp.innerHTML=lines[i]+'<small>• avisos do dono</small>';lastTalk=Date.now();
  },20000);
})();
