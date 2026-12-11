-- AVESSO Emblemas // catálogo de 100 com concessão automática
-- Migration 20261210180000 — PR fix/emblemas-auto
-- Spec: workspace/avesso-emblemas/CATALOGO-ADOTADO-100-EMBLEMAS.md (catálogo
-- adotado, 100 emblemas; raridades corrigidas: common 17, uncommon 32,
-- rare 30, epic 16, event 5).
--
-- O que esta migration faz:
--   1. avesso_badge_settings: corte do beta (primeira_dobra) e aniversário
--      da rede (aniversariante_do_fluxo) — NULL = desabilitado, nunca dispara.
--   2. profiles: adiciona onboarding_completed_at / onboarding_version
--      (o app.js já lê e escreve essas colunas em completeOnboarding; elas
--      não existiam em nenhuma migration — bug pré-existente corrigido aqui;
--      sem elas, o update do onboarding falharia e #2 nunca dispararia).
--   3. avesso_mode_history: log de histórico de modos (exceção explícita à
--      regra "sem tabelas novas" — #80-#86 exigem o modo vigente no tempo;
--      o banco só guarda o modo atual). Alimentado por trigger em
--      user_world_preferences; backfill semeia o modo atual de cada usuário.
--   4. Seed/update dos 100 emblemas (badges + avesso_item_catalog, com
--      metadata.criteria/glyph lidos pelo rewards-center.js). Os 4 emblemas
--      seedados (primeira_dobra, presenca_real, voz_da_praca,
--      cumplice_de_verdade) são ATUALIZADOS, nunca inseridos duas vezes.
--      Os 5 emblemas criados pelo Humberto no admin (ex.: HONRA À PROCURA)
--      NÃO são tocados.
--   5. public.avesso_grant_badge: concessão idempotente (security definer,
--      insert ... on conflict do nothing, source='auto:<regra>', evidência
--      em metadata). NÃO exposta ao cliente (revoke de public/anon/
--      authenticated) — só triggers/servidor concedem.
--   6. public.avesso_evaluate_badges: avalia as regras contra os dados
--      existentes; chamada pelos triggers de evento e pelo backfill.
--      #100 (50 outros emblemas) é avaliada POR ÚLTIMO, após as demais
--      concessões da mesma execução.
--   7. Triggers de evento (posts, responses, post_reactions, plaza_messages,
--      direct_messages, friendships, stories, story_reactions,
--      story_comments, guestbook_entries, profile_photos,
--      user_world_preferences, profiles, avesso_activity_sessions).
--      O avaliador nunca bloqueia a ação do usuário: qualquer erro vira
--      WARNING no log do Postgres e o INSERT original segue.
--   8. Backfill: avalia todos os perfis existentes e concede o que já foi
--      ganho (contagens no RAISE NOTICE).
--
-- Regras que NÃO disparam (implementadas como escrito, ou desabilitadas):
--   #17 primeiro_relato — não há categoria/tag de desabafo nos posts.
--     Regra desabilitada (sem campo para medir); ver PR.
--   #23 conselho_do_velho_chico — não existe perfil 'velho_chico'.
--     Implementada como escrito (resposta na Praça de @velho_chico);
--     nunca dispara até a persona existir.
--   #24 audiencia_com_a_maquina — não existe perfil '@sistema' nem tag
--     de suporte/sugestão nos posts. Implementada a metade "@sistema"
--     (resposta de @sistema a post seu); a metade "tag" não tem modelo
--     de dados.
--   #36 rascunho_infinito — post com >2000 caracteres. Implementado como
--     escrito; INALCANÇÁVEL enquanto o CHECK de posts.body for 12-420
--     (app.js:3152 recusa >420). Não mudamos o número sem decisão dele.
--   #47 assembleia_geral — avaliada SOMENTE no momento da mensagem
--     (trigger de plaza_messages, >100 simultâneos via
--     avesso_concurrent_users); o backfill tenta o histórico com a
--     mesma definição.
--   #95 abalo_sismico — não há log de instabilidade/latência.
--     Regra desabilitada; ver PR.
--   #1 primeira_dobra — dispara só quando beta_cutoff for definido em
--     avesso_badge_settings. Depois de definir, rodar:
--       select public.avesso_evaluate_badges(id) from public.profiles;
--   #22 ano_zero — "primeiro ano" = criado antes de (primeira conta da
--     rede + 1 ano). #91 aniversariante_do_fluxo — aniversário = mês/dia
--     da primeira conta da rede, salvo override em
--     avesso_badge_settings.network_anniversary_month/day.
--   #21 cacador_de_panes — núcleo mensurável (15x pane_mas_gostei
--     recebidas); filtro "sobre bugs/sistema" removido (sem tag de tema).
--   #18 canto_arrumado — bio + avatar + wallpaper diferente do padrão
--     (não há campo de imagem de capa; wallpaper é a aproximação;
--     link/interesses não existem).
--   #39 arquivo_morto — interpretado como >=100 posts acumulados
--     (não há recurso de arquivamento de posts).
--   #46 interferencia_na_linha — implementado como escrito (10 msgs em
--     <120s); tensiona com rate limit/moderação, ver PR.
--   #80-#86 — medidos pelo log avesso_mode_history. Trocas ANTERIORES a
--     esta migration não existem no log (backfill semeia só o modo atual).
--   #84 espectador_profissional — 100h em Observador SEM publicar nada
--     (posts/respostas/mensagens na Praça criados no modo Observador = 0).
--   #94 detector_de_feriado — só feriados FIXOS (01-01, 04-21, 05-01,
--     09-07, 10-12, 11-02, 11-15, 12-25); móveis (Carnaval, Corpus
--     Christi, Sexta Santa) não entram.
--   #30 retorno_nao_solicitado — "inatividade total" = sem posts,
--     respostas, mensagens na Praça, DMs ou presença qualificada nos 30
--     dias anteriores à publicação, com atividade anterior a isso.
--   #99 madrugada_em_claro — noite conta se há sessão com >=600s
--     qualificados sobrepondo [02:00,05:00] (America/Sao_Paulo) por
--     >=60 min.
--   Dias de presença (#3/#7/#8) = dias UTC com >=600s qualificados.
--   Streaks (#25-#28) = dias consecutivos com >=60s qualificados.
--
-- Arte: 76 ícones em assets/badges/<slug>.png; #25-#48 usam o placeholder
-- assets/avesso-app-icon.svg até o Humberto enviar a grade. Os 4 SVGs
-- órfãos antigos (assets/badges/*.svg, zero referências no código) são
-- removidos na PR, fora desta migration.
--
-- APÓS O MERGE: aplicar esta migration MANUALMENTE no Supabase de
-- produção (SQL Editor). O deploy do Pages sozinho não muda o banco.

-- ---------------------------------------------------------------------------
-- 1. Configuração dos emblemas (datas a definir pelo Humberto)
-- ---------------------------------------------------------------------------
create table if not exists public.avesso_badge_settings (
  id text primary key default 'global',
  beta_cutoff timestamptz,
  network_anniversary_month integer check (network_anniversary_month between 1 and 12),
  network_anniversary_day integer check (network_anniversary_day between 1 and 31),
  updated_at timestamptz not null default now()
);
comment on table public.avesso_badge_settings is
  'AVESSO emblemas: beta_cutoff = fim do beta (#1 primeira_dobra; NULL = desabilitado). network_anniversary_month/day = aniversário da rede (#91; NULL = mês/dia da primeira conta criada). Definir via SQL Editor; sem acesso pelo cliente.';
alter table public.avesso_badge_settings enable row level security;
insert into public.avesso_badge_settings (id, beta_cutoff, network_anniversary_month, network_anniversary_day)
values ('global', null, null, null)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Onboarding no perfil (bug pré-existente: app.js lê/escreve, mas as
--    colunas não existiam em nenhuma migration)
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_version integer not null default 0;

-- ---------------------------------------------------------------------------
-- 3. Histórico de modos (exceção explícita à regra "sem tabelas novas")
-- ---------------------------------------------------------------------------
create table if not exists public.avesso_mode_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('observer','world','chaos')),
  changed_at timestamptz not null default now(),
  source text not null default 'trigger' check (source in ('trigger','backfill'))
);
comment on table public.avesso_mode_history is
  'AVESSO emblemas #80-#86: log de histórico de participation_mode. Uma linha por mudança de modo (+ a linha inicial). Sem acesso pelo cliente; só o avaliador (security definer) lê.';
alter table public.avesso_mode_history enable row level security;
create index if not exists avesso_mode_history_user_time_idx
  on public.avesso_mode_history (user_id, changed_at);
create index if not exists plaza_messages_reply_to_idx
  on public.plaza_messages (reply_to) where reply_to is not null;

-- ---------------------------------------------------------------------------
-- 4. Seed/update dos 100 emblemas (gerado por parse-catalogo.py)
-- ---------------------------------------------------------------------------
-- Seed gerado por parse-catalogo.py a partir de
-- CATALOGO-ADOTADO-100-EMBLEMAS.md + grades-cortadas/corte.json.
-- 100 emblemas; raridades: common 17, uncommon 32, rare 30,
-- epic 16, event 5. Arte: 76 PNGs em assets/badges/<slug>.png;
-- #25-48 usam o placeholder assets/avesso-app-icon.svg.
insert into public.badges (slug,name,description,image_path,active)
values
  ('primeira_dobra','Primeira Dobra','Estava aqui antes do sistema aprender a se apresentar.','assets/badges/primeira_dobra.png',true),
  ('boas_vindas_do_sistema','Boas-Vindas do Sistema','Completou a introdução sem pular nenhuma tela. O sistema anotou.','assets/badges/boas_vindas_do_sistema.png',true),
  ('presenca_real','Presença Real','Ficou de verdade, não só com a aba aberta.','assets/badges/presenca_real.png',true),
  ('voz_da_praca','Voz da Praça','Fala, é ouvido e responde. A Praça reconhece quem mora nela.','assets/badges/voz_da_praca.png',true),
  ('cumplice_de_verdade','Cúmplice de Verdade','Um vínculo bilateral e consolidado. O sistema registrou os dois lados.','assets/badges/cumplice_de_verdade.png',true),
  ('primeira_publicacao','Primeira Publicação','O primeiro post. O sistema fingiu que não estava olhando.','assets/badges/primeira_publicacao.png',true),
  ('mes_inteiro','Mês Inteiro','Trinta dias de presença real. Nem o sistema aguenta tanto.','assets/badges/mes_inteiro.png',true),
  ('meio_ano_aqui','Meio Ano Aqui','Seis meses. O computador já considera você parte do hardware.','assets/badges/meio_ano_aqui.png',true),
  ('cem_horas','Cem Horas','Cem horas de presença qualificada. Isso aqui já é endereço.','assets/badges/cem_horas.png',true),
  ('mil_publicacoes','Mil Publicações','Mil posts. O Arquivo Morto pediu reforço.','assets/badges/mil_publicacoes.png',true),
  ('primeira_resposta','Primeira Resposta','Respondeu alguém. Conversa de verdade, não só publicação.','assets/badges/primeira_resposta.png',true),
  ('conversa_fiada','Conversa Fiada','Respondeu dez moradores diferentes. A Praça é conversa, não monólogo.','assets/badges/conversa_fiada.png',true),
  ('eco_da_praca','Eco da Praça','Duzentas e cinquenta mensagens. A Praça repete você até sem você.','assets/badges/eco_da_praca.png',true),
  ('recado_deixado','Recado Deixado','Deixou um recado no Canto de alguém. A parede lembrou.','assets/badges/recado_deixado.png',true),
  ('detector_de_humanos','Detector de Humanos','Detectou humanos 25 vezes. O teste de Turing é você.','assets/badges/detector_de_humanos.png',true),
  ('pane_apreciada','Pane Apreciada','Gostou de 25 panes. O 404 agradece, sem admitir.','assets/badges/pane_apreciada.png',true),
  ('primeiro_relato','Primeiro Relato','Você confessou algo ao fluxo. Agora todos sabem, ou fingem que não viram.','assets/badges/primeiro_relato.png',true),
  ('canto_arrumado','Canto Arrumado','Colocou uma capa, preencheu a bio e fingiu que este espaço tem dono.','assets/badges/canto_arrumado.png',true),
  ('filho_da_noite','Filho da Noite','Atividade registrada no pico da insônia. O sol é um mito urbano.','assets/badges/filho_da_noite.png',true),
  ('escriba_da_madrugada','Escriba da Madrugada','A máquina nunca dorme, e você aparentemente também não tem vida social.','assets/badges/escriba_da_madrugada.png',true),
  ('cacador_de_panes','Caçador de Panes','Viu o sistema engasgar e fez questão de registrar. O monitor agradece.','assets/badges/cacador_de_panes.png',true),
  ('ano_zero','Ano Zero','Você estava aqui quando tudo era só mato sintético e código instável.','assets/badges/ano_zero.png',true),
  ('conselho_do_velho_chico','Conselho do Velho Chico','"Velho Chico" no AVESSO refere-se ao moderador/habitante histórico ou chatbot de suporte.','assets/badges/conselho_do_velho_chico.png',true),
  ('audiencia_com_a_maquina','Audiência com a Máquina','A moderação ou o algoritmo central te deu atenção. Não se sinta tão especial assim.','assets/badges/audiencia_com_a_maquina.png',true),
  ('bateu_o_ponto','Bateu o Ponto','Sete dias seguidos abrindo isso aqui. Nenhum prêmio em dinheiro envolvido.','assets/avesso-app-icon.svg',true),
  ('fregues_do_fluxo','Freguês do Fluxo','30 dias de presença. Você já reconhece os avatares pelo nível de desespero.','assets/avesso-app-icon.svg',true),
  ('inquilino_do_avesso','Inquilino do AVESSO','90 dias ininterruptos. O aluguel mental está vencido, mas você continua aqui.','assets/avesso-app-icon.svg',true),
  ('mobiliario_fixo','Mobiliário Fixo','Um ano inteiro sem faltar um dia. O suporte técnico está preocupado.','assets/avesso-app-icon.svg',true),
  ('maratona_silenciosa','Maratona Silenciosa','10 horas seguidas de presença ativa qualificada. Vá piscar os olhos, sério.','assets/avesso-app-icon.svg',true),
  ('retorno_nao_solicitado','Retorno Não Solicitado','Você sumiu por um mês e voltou. Ninguém tinha notado, mas bem-vindo de volta.','assets/avesso-app-icon.svg',true),
  ('insistencia_cronica','Insistência Crônica','Acumulou 500 horas de tela ativa qualificada. Sua retina já é propriedade da rede.','assets/avesso-app-icon.svg',true),
  ('monologo_inicial','Monólogo Inicial','Soltou 10 posts no vazio. Algum dia alguém talvez leia.','assets/avesso-app-icon.svg',true),
  ('discurso_do_palanque','Discurso do Palanque','50 posts publicados. A máquina já catalogou seu vocabulário básico.','assets/avesso-app-icon.svg',true),
  ('cronista_do_cotidiano','Cronista do Cotidiano','200 publicações. Metade delas você provavelmente apagaria se pudesse.','assets/avesso-app-icon.svg',true),
  ('arquivista_do_caos','Arquivista do Caos','500 posts. O disco rígido do servidor já reclama do seu nome.','assets/avesso-app-icon.svg',true),
  ('rascunho_infinito','Rascunho Infinito','Escreveu um textão com mais de 2.000 caracteres. Quem tem tempo de ler?','assets/avesso-app-icon.svg',true),
  ('minimalista_compulsivo','Minimalista Compulsivo','20 posts com menos de 15 caracteres. Economia de palavras ou preguiça extrema?','assets/avesso-app-icon.svg',true),
  ('cabo_de_guerra','Cabo de Guerra','Um post seu gerou mais de 50 comentários. O circo pegou fogo.','assets/avesso-app-icon.svg',true),
  ('arquivo_morto','Arquivo Morto','Postou 100 relatos que foram arquivados ou mantidos no álbum/canto.','assets/avesso-app-icon.svg',true),
  ('passageiro_da_praca','Passageiro da Praça','Mandou a primeira mensagem no burburinho coletivo.','assets/avesso-app-icon.svg',true),
  ('falador_de_esquina','Falador de Esquina','100 mensagens enviadas na Praça Central. Já achou sua panelinha.','assets/avesso-app-icon.svg',true),
  ('habitante_do_coreto','Habitante do Coreto','500 mensagens na Praça Central. Você basicamente mora na calçada digital.','assets/avesso-app-icon.svg',true),
  ('voz_da_razao','Voz da Razão (Ou Não)','2.000 interações na Praça. A praça é sua, o juízo é que sumiu.','assets/avesso-app-icon.svg',true),
  ('puxador_de_conversa','Puxador de Conversa','Iniciou 10 tópicos ou discussões na Praça que renderam respostas.','assets/avesso-app-icon.svg',true),
  ('agente_do_debate','Agente do Debate','Respondeu a 50 habitantes diferentes na Praça. Sociabilidade compulsiva.','assets/avesso-app-icon.svg',true),
  ('interferencia_na_linha','Interferência na Linha','10 mensagens na Praça no intervalo de 2 minutos. Calma, respira.','assets/avesso-app-icon.svg',true),
  ('assembleia_geral','Assembleia Geral','Estava presente e ativo na Praça com mais de 100 pessoas online simultâneas.','assets/avesso-app-icon.svg',true),
  ('aperto_de_mao_criptografado','Aperto de Mão Criptografado','Aceitou o primeiro pedido de amizade. Agora é cúmplice oficial.','assets/avesso-app-icon.svg',true),
  ('dupla_dinamica','Dupla Dinâmica','10 amizades ativas. Já dá para formar uma quadrilha de debates.','assets/badges/dupla_dinamica.png',true),
  ('rede_de_cobertura','Rede de Cobertura','50 amizades aceitas. Meio mundo te conhece, o outro meio desconfia.','assets/badges/rede_de_cobertura.png',true),
  ('sindicato_dos_cumplices','Sindicato dos Cúmplices','150 amizades no AVESSO. Você é quase um relações públicas da margem.','assets/badges/sindicato_dos_cumplices.png',true),
  ('sussurro_no_escuro','Sussurro no Escuro','Mandou a primeira DM privada. Segredos que a máquina armazena.','assets/badges/sussurro_no_escuro.png',true),
  ('conversa_de_canto','Conversa de Canto','Trocou mais de 500 DMs com alguém. Praticamente uma linha direta de fofoca.','assets/badges/conversa_de_canto.png',true),
  ('correspondente_oculto','Correspondente Oculto','Enviou DMs para 20 pessoas diferentes. Disseminando conspirações em privado.','assets/badges/correspondente_oculto.png',true),
  ('confidente_maximo','Confidente Máximo','Acumulou 10.000 mensagens diretas enviadas. A vida acontece nos bastidores.','assets/badges/confidente_maximo.png',true),
  ('amargura_sincera','Amargura Sincera','Distribuiu 50 reações infelizmente_gostei. Dói admitir, né?','assets/badges/amargura_sincera.png',true),
  ('selo_de_utilidade','Selo de Utilidade','Deu 50 reações isso_prestou. Um milagre em meio ao caos.','assets/badges/selo_de_utilidade.png',true),
  ('preservador_analogico','Preservador Analógico','Usou salvaria_disquete 50 vezes. Nostalgia ou paranoia de backup?','assets/badges/preservador_analogico.png',true),
  ('velocidade_de_conexao','Velocidade de Conexão','Deu 50 modem_aprovou. O som do dial-up ecoa no seu peito.','assets/badges/velocidade_de_conexao.png',true),
  ('capturador_de_carbono','Capturador de Carbono','Usou humano_detectado 50 vezes. Encontrou vida inteligente por aqui.','assets/badges/capturador_de_carbono.png',true),
  ('remorso_literario','Remorso Literário','Deu 50 li_me_arrependi. O tempo gasto que nunca mais vai voltar.','assets/badges/remorso_literario.png',true),
  ('concordancia_dolorosa','Concordância Dolorosa','Deu 50 infelizmente_concordo. A verdade dói, mas você assinou embaixo.','assets/badges/concordancia_dolorosa.png',true),
  ('simpatia_pelo_erro','Simpatia pelo Erro','Deu 50 pane_mas_gostei. O sistema quebrou e você achou lindo.','assets/badges/simpatia_pelo_erro.png',true),
  ('gosto_amargo_alheio','Gosto Amargo Alheio','Recebeu 50 infelizmente_gostei. Eles odiaram amar o que você escreveu.','assets/badges/gosto_amargo_alheio.png',true),
  ('utilidade_publica','Utilidade Pública','Recebeu 50 isso_prestou. Pelo menos algo que você disse serviu para alguém.','assets/badges/utilidade_publica.png',true),
  ('patrimonio_magnetico','Patrimônio Magnético','Recebeu 50 salvaria_disquete. Seu post virou relíquia digital.','assets/badges/patrimonio_magnetico.png',true),
  ('homologado_pelo_barulho','Homologado pelo Barulho','Recebeu 50 modem_aprovou. Seu ruído foi aprovado pela comunidade.','assets/badges/homologado_pelo_barulho.png',true),
  ('evidencia_biologica','Evidência Biológica','Recebeu 50 humano_detectado. Parabéns, provou que não é um chatbot.','assets/badges/evidencia_biologica.png',true),
  ('tortura_textual','Tortura Textual','Recebeu 50 li_me_arrependi. Você fez as pessoas perderem tempo precioso.','assets/badges/tortura_textual.png',true),
  ('cumplice_de_consenso','Cúmplice de Consenso','Recebeu 50 infelizmente_concordo. Você expressou o que ninguém queria admitir.','assets/badges/cumplice_de_consenso.png',true),
  ('efeito_pane','Efeito Pane','Recebeu 50 pane_mas_gostei. Seu post causou curto-circuito de empatia.','assets/badges/efeito_pane.png',true),
  ('flash_efemero','Flash Efêmero','Publicou sua primeira story. 24 horas e vira fumaça.','assets/badges/flash_efemero.png',true),
  ('cineasta_do_absurdo','Cineasta do Absurdo','30 stories publicadas. O cotidiano registrado em pedaços temporários.','assets/badges/cineasta_do_absurdo.png',true),
  ('cronica_do_dia','Crônica do Dia','Publicou 5 stories no mesmo dia. Bastante pressa em ser visto.','assets/badges/cronica_do_dia.png',true),
  ('espectador_assiduo','Espectador Assíduo','Reagiu ou comentou em 100 stories alheias. Curioso profissional.','assets/badges/espectador_assiduo.png',true),
  ('album_de_familia_estranha','Álbum de Família Estranha','Postou a primeira foto no álbum do Canto. Registro visual da sua estadia.','assets/badges/album_de_familia_estranha.png',true),
  ('galeria_de_evidencias','Galeria de Evidências','20 fotos no álbum do Canto. Uma vida inteira documentada em pixels.','assets/badges/galeria_de_evidencias.png',true),
  ('curador_de_recados','Curador de Recados','Recebeu 15 recados de habitantes no mural do seu Canto.','assets/badges/curador_de_recados.png',true),
  ('visitante_de_canto','Visitante de Canto','Deixou 30 recados nos Cantos alheios. Grafiteiro digital.','assets/badges/visitante_de_canto.png',true),
  ('testemunha_ocular','Testemunha Ocular','Passou 30 dias no modo Observador. Só olhando, sem se comprometer.','assets/badges/testemunha_ocular.png',true),
  ('agente_do_cotidiano','Agente do Cotidiano','Passou 30 dias no modo Mundo. Vivendo a rotina protocolar da rede.','assets/badges/agente_do_cotidiano.png',true),
  ('entusiasta_da_desordem','Entusiasta da Desordem','Passou 30 dias no modo Caos. Onde a lógica vai para morrer.','assets/badges/entusiasta_da_desordem.png',true),
  ('turista_de_realidades','Turista de Realidades','Alternou entre os três modos de participação pelo menos 5 vezes.','assets/badges/turista_de_realidades.png',true),
  ('espectador_profissional','Espectador Profissional','100 horas de presença ativa no modo Observador sem publicar nada.','assets/badges/espectador_profissional.png',true),
  ('nativo_do_mundo','Nativo do Mundo','Publicou 100 posts enquanto no modo Mundo. O cidadão padrão.','assets/badges/nativo_do_mundo.png',true),
  ('general_do_caos','General do Caos','Publicou 100 posts enquanto no modo Caos. Semeador de discórdia.','assets/badges/general_do_caos.png',true),
  ('trimestre_de_sobrevivencia','Trimestre de Sobrevivência','90 dias de idade da conta. Você já não é mais novato.','assets/badges/trimestre_de_sobrevivencia.png',true),
  ('veterano_de_meia_tigela','Veterano de Meia-Tigela','180 dias de conta. Conhece as piadas internas e as panes habituais.','assets/badges/veterano_de_meia_tigela.png',true),
  ('primeiro_ciclo','Primeiro Ciclo','Um ano completo de AVESSO. Sobreviveu às atualizações e aos surtos.','assets/badges/primeiro_ciclo.png',true),
  ('duas_voltas','Duas Voltas','Dois anos de conta ativa. Você já faz parte da arquitetura.','assets/badges/duas_voltas.png',true),
  ('aniversariante_do_fluxo','Aniversariante do Fluxo','Presente no dia em que o AVESSO completa aniversário anual.','assets/badges/aniversariante_do_fluxo.png',true),
  ('vigilante_do_fim_do_ano','Vigilante do Fim do Ano','Postou na virada do ano. Prioridades questionáveis de réveillon.','assets/badges/vigilante_do_fim_do_ano.png',true),
  ('madrugador_de_domingo','Madrugador de Domingo','Atividade ativa às 6 da manhã de um domingo. O que houve com seu sono?','assets/badges/madrugador_de_domingo.png',true),
  ('detector_de_feriado','Detector de Feriado','Presente nos dias em que o mundo normal para e o AVESSO continua ligado.','assets/badges/detector_de_feriado.png',true),
  ('abalo_sismico','Abalo Sísmico','Postou no exato momento de uma lentidão ou instabilidade geral.','assets/badges/abalo_sismico.png',true),
  ('mare_de_reacoes','Maré de Reações','Recebeu as 8 reações diferentes no mesmo post. Uma salada de sentimentos.','assets/badges/mare_de_reacoes.png',true),
  ('voz_ecoante','Voz Ecoante','Um post seu foi rebatido/respondido por mais de 30 habitantes diferentes.','assets/badges/voz_ecoante.png',true),
  ('equilibrio_instavel','Equilíbrio Instável','Post com número idêntico de reações positivas e negativas do AVESSO.','assets/badges/equilibrio_instavel.png',true),
  ('madrugada_em_claro','Madrugada em Claro','Registrar atividade contínua por 4 madrugadas consecutivas.','assets/badges/madrugada_em_claro.png',true),
  ('cidadao_do_avesso','Cidadão do AVESSO','Conquistou 50 emblemas do catálogo. A máquina te reconhece como parte de si.','assets/badges/cidadao_do_avesso.png',true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  image_path = excluded.image_path,
  active = excluded.active;

-- Catálogo econômico (o trigger avesso_badges_catalog_sync cria a
-- linha com raridade common no conflito; este upsert corrige a
-- raridade e grava metadata.criteria / metadata.glyph, lidos pelo
-- rewards-center.js. Roda DEPOIS do upsert de badges.
insert into public.avesso_item_catalog
  (slug,item_type,name,description,asset_path,rarity,tradable,
   soulbound,active,sort_order,badge_id,metadata)
select
  b.slug,
  'badge',
  b.name,
  b.description,
  b.image_path,
  s.rarity,
  false,
  true,
  true,
  s.adopted_number,
  b.id,
  jsonb_build_object('criteria', s.criteria, 'glyph', s.glyph,
    'adopted_number', s.adopted_number, 'rule', s.rule)
from (values
  ('primeira_dobra','event',1,'Conta criada antes do fim do beta (data a definir).','✧','beta_cutoff'),
  ('boas_vindas_do_sistema','common',2,'Introdução/onboarding concluído.','◆','onboarding_done'),
  ('presenca_real','rare',3,'7 dias distintos com ≥10 min qualificados cada.','★','presence_days_7_10min'),
  ('voz_da_praca','rare',4,'≥10 mensagens na Praça em ≥5 dias distintos, com respostas de ≥3 usuários distintos E respostas dadas a ≥3 usuários distintos.','★','plaza_reciprocal'),
  ('cumplice_de_verdade','epic',5,'Amizade aceita com ≥14 dias E ≥10 DMs em cada sentido.','✦','friendship_14d_dm10'),
  ('primeira_publicacao','common',6,'≥1 post publicado.','◆','posts_ge_1'),
  ('mes_inteiro','uncommon',7,'30 dias distintos com ≥10 min qualificados cada.','◇','presence_days_30_10min'),
  ('meio_ano_aqui','epic',8,'180 dias distintos com ≥10 min qualificados cada.','✦','presence_days_180_10min'),
  ('cem_horas','epic',9,'≥100h de presença qualificada acumuladas.','✦','presence_total_100h'),
  ('mil_publicacoes','epic',10,'≥1000 posts.','✦','posts_ge_1000'),
  ('primeira_resposta','common',11,'≥1 resposta a post de outra pessoa.','◆','responses_ge_1'),
  ('conversa_fiada','uncommon',12,'Respostas dadas a ≥10 usuários distintos.','◇','responses_distinct_users_10'),
  ('eco_da_praca','epic',13,'≥250 mensagens na Praça.','✦','plaza_ge_250'),
  ('recado_deixado','common',14,'≥1 recado escrito.','◆','guestbook_given_ge_1'),
  ('detector_de_humanos','rare',15,'≥25 reações `humano_detectado` dadas.','★','reactions_given_humano_25'),
  ('pane_apreciada','rare',16,'≥25 reações `pane_mas_gostei` dadas.','★','reactions_given_pane_25'),
  ('primeiro_relato','common',17,'Publicar o primeiro post com a categoria/tag de desabafo ou relato pessoal.','◆','disabled_no_tag'),
  ('canto_arrumado','common',18,'Ter o perfil do Canto 100% preenchido (bio, foto de perfil, imagem de capa e link/interesses).','◆','profile_complete'),
  ('filho_da_noite','common',19,'Registrar pelo menos 1 post ou resposta na Praça entre as 01:00 e as 04:59 da madrugada.','◆','night_activity_1'),
  ('escriba_da_madrugada','rare',20,'Publicar pelo menos 30 posts ou respostas entre as 01:00 e as 04:59 da madrugada (acumulados).','★','night_activity_30'),
  ('cacador_de_panes','rare',21,'Receber 15 reações do tipo `pane_mas_gostei` em posts ou relatos sobre bugs/sistema.','★','reactions_received_pane_15'),
  ('ano_zero','event',22,'Conta criada ou atividade registrada durante o período de lançamento/primeiro ano da rede.','✧','first_year'),
  ('conselho_do_velho_chico','rare',23,'Receber uma resposta direta ou reação oficial da conta do "Velho Chico" (perfil de sistema/moderação) na Praça Central.','★','reply_from_velho_chico'),
  ('audiencia_com_a_maquina','epic',24,'Receber resposta oficial da conta central do sistema (@sistema ou moderação do AVESSO) em post marcado com tag de suporte/sugestão.','✦','reply_from_sistema'),
  ('bateu_o_ponto','common',25,'Acessar o sistema com atividade ativa em 7 dias consecutivos.','◆','streak_7'),
  ('fregues_do_fluxo','uncommon',26,'Acessar o sistema com atividade ativa em 30 dias consecutivos.','◇','streak_30'),
  ('inquilino_do_avesso','rare',27,'Acessar o sistema com atividade ativa em 90 dias consecutivos.','★','streak_90'),
  ('mobiliario_fixo','epic',28,'Acessar o sistema com atividade ativa em 365 dias consecutivos.','✦','streak_365'),
  ('maratona_silenciosa','uncommon',29,'Acumular 10 horas de presença ativa qualificada em um único período de 24 horas.','◇','presence_10h_24h'),
  ('retorno_nao_solicitado','uncommon',30,'Fazer login e publicar após mais de 30 dias de inatividade total.','◇','return_after_30d'),
  ('insistencia_cronica','rare',31,'Totalizar 500 horas de tempo de presença ativa qualificada acumuladas na conta.','★','presence_total_500h'),
  ('monologo_inicial','common',32,'Publicar um total de 10 posts no perfil ou no fluxo geral.','◆','posts_ge_10'),
  ('discurso_do_palanque','uncommon',33,'Publicar um total de 50 posts.','◇','posts_ge_50'),
  ('cronista_do_cotidiano','rare',34,'Publicar um total de 200 posts.','★','posts_ge_200'),
  ('arquivista_do_caos','epic',35,'Publicar um total de 500 posts.','✦','posts_ge_500'),
  ('rascunho_infinito','uncommon',36,'Publicar um post com mais de 2.000 caracteres de texto.','◇','post_gt_2000_chars'),
  ('minimalista_compulsivo','uncommon',37,'Publicar 20 posts contendo até 15 caracteres cada.','◇','posts_short_20'),
  ('cabo_de_guerra','rare',38,'Publicar um post que receba pelo menos 50 respostas de outros habitantes.','★','post_replies_50'),
  ('arquivo_morto','rare',39,'Ter 100 posts ativos acumulados no histórico do Canto.','★','posts_ge_100'),
  ('passageiro_da_praca','common',40,'Enviar a primeira mensagem na Praça Central.','◆','plaza_ge_1'),
  ('falador_de_esquina','uncommon',41,'Enviar um total de 100 mensagens na Praça Central.','◇','plaza_ge_100'),
  ('habitante_do_coreto','rare',42,'Enviar um total de 500 mensagens na Praça Central.','★','plaza_ge_500'),
  ('voz_da_razao','epic',43,'Enviar um total de 2.000 mensagens na Praça Central.','✦','plaza_ge_2000'),
  ('puxador_de_conversa','uncommon',44,'Iniciar 10 conversas na Praça Central que recebam pelo menos 5 respostas cada.','◇','plaza_threads_10x5'),
  ('agente_do_debate','rare',45,'Responder a mensagens de 50 habitantes distintos na Praça Central.','★','plaza_replied_users_50'),
  ('interferencia_na_linha','rare',46,'Enviar 10 mensagens na Praça Central em menos de 120 segundos.','★','plaza_10_in_120s'),
  ('assembleia_geral','epic',47,'Enviar mensagem na Praça Central durante pico de simultaneidade (>100 ativos).','✦','plaza_peak_100'),
  ('aperto_de_mao_criptografado','common',48,'Ter a primeira amizade aceita no sistema.','◆','friends_ge_1'),
  ('dupla_dinamica','uncommon',49,'Ter um total de 10 amizades aceitas e ativas.','◇','friends_ge_10'),
  ('rede_de_cobertura','rare',50,'Ter um total de 50 amizades aceitas e ativas.','★','friends_ge_50'),
  ('sindicato_dos_cumplices','epic',51,'Ter um total de 150 amizades aceitas e ativas.','✦','friends_ge_150'),
  ('sussurro_no_escuro','common',52,'Enviar a primeira mensagem direta (DM).','◆','dms_sent_ge_1'),
  ('conversa_de_canto','uncommon',53,'Trocar 500 DMs acumuladas com um mesmo usuário cúmplice.','◇','dms_pair_500'),
  ('correspondente_oculto','rare',54,'Enviar DMs para pelo menos 20 destinatários diferentes.','★','dms_recipients_20'),
  ('confidente_maximo','epic',55,'Enviar um total de 10.000 DMs (geral acumulado).','✦','dms_sent_ge_10000'),
  ('amargura_sincera','uncommon',56,'Dar a reação `infelizmente_gostei` 50 vezes.','◇','reactions_given_infelizmente_gostei_50'),
  ('selo_de_utilidade','uncommon',57,'Dar a reação `isso_prestou` 50 vezes.','◇','reactions_given_isso_prestou_50'),
  ('preservador_analogico','uncommon',58,'Dar a reação `salvaria_disquete` 50 vezes.','◇','reactions_given_salvaria_disquete_50'),
  ('velocidade_de_conexao','uncommon',59,'Dar a reação `modem_aprovou` 50 vezes.','◇','reactions_given_modem_aprovou_50'),
  ('capturador_de_carbono','uncommon',60,'Dar a reação `humano_detectado` 50 vezes.','◇','reactions_given_humano_detectado_50'),
  ('remorso_literario','uncommon',61,'Dar a reação `li_me_arrependi` 50 vezes.','◇','reactions_given_li_me_arrependi_50'),
  ('concordancia_dolorosa','uncommon',62,'Dar a reação `infelizmente_concordo` 50 vezes.','◇','reactions_given_infelizmente_concordo_50'),
  ('simpatia_pelo_erro','uncommon',63,'Dar a reação `pane_mas_gostei` 50 vezes.','◇','reactions_given_pane_mas_gostei_50'),
  ('gosto_amargo_alheio','uncommon',64,'Receber a reação `infelizmente_gostei` 50 vezes em suas publicações.','◇','reactions_received_infelizmente_gostei_50'),
  ('utilidade_publica','uncommon',65,'Receber a reação `isso_prestou` 50 vezes em suas publicações.','◇','reactions_received_isso_prestou_50'),
  ('patrimonio_magnetico','rare',66,'Receber a reação `salvaria_disquete` 50 vezes em suas publicações.','★','reactions_received_salvaria_disquete_50'),
  ('homologado_pelo_barulho','uncommon',67,'Receber a reação `modem_aprovou` 50 vezes em suas publicações.','◇','reactions_received_modem_aprovou_50'),
  ('evidencia_biologica','rare',68,'Receber a reação `humano_detectado` 50 vezes em suas publicações.','★','reactions_received_humano_detectado_50'),
  ('tortura_textual','uncommon',69,'Receber a reação `li_me_arrependi` 50 vezes em suas publicações.','◇','reactions_received_li_me_arrependi_50'),
  ('cumplice_de_consenso','rare',70,'Receber a reação `infelizmente_concordo` 50 vezes em suas publicações.','★','reactions_received_infelizmente_concordo_50'),
  ('efeito_pane','rare',71,'Receber a reação `pane_mas_gostei` 50 vezes em suas publicações.','★','reactions_received_pane_mas_gostei_50'),
  ('flash_efemero','common',72,'Publicar a primeira story na conta.','◆','stories_ge_1'),
  ('cineasta_do_absurdo','uncommon',73,'Publicar 30 stories acumuladas.','◇','stories_ge_30'),
  ('cronica_do_dia','rare',74,'Publicar 5 ou mais stories no período de 24 horas.','★','stories_5_in_24h'),
  ('espectador_assiduo','uncommon',75,'Deixar 100 reações ou comentários em stories de outros habitantes.','◇','story_engagement_100'),
  ('album_de_familia_estranha','common',76,'Adicionar a primeira foto ao Álbum no Canto.','◆','photos_ge_1'),
  ('galeria_de_evidencias','uncommon',77,'Ter 20 fotos adicionadas ao Álbum do Canto.','◇','photos_ge_20'),
  ('curador_de_recados','uncommon',78,'Ter 15 recados recebidos de outros habitantes no Canto.','◇','guestbook_received_ge_15'),
  ('visitante_de_canto','uncommon',79,'Deixar 30 recados acumulados nos Cantos de outros habitantes.','◇','guestbook_given_ge_30'),
  ('testemunha_ocular','common',80,'Permanecer 30 dias configurado no modo Observador.','◆','mode_days_observer_30'),
  ('agente_do_cotidiano','common',81,'Permanecer 30 dias configurado no modo Mundo.','◆','mode_days_world_30'),
  ('entusiasta_da_desordem','common',82,'Permanecer 30 dias configurado no modo Caos.','◆','mode_days_chaos_30'),
  ('turista_de_realidades','uncommon',83,'Trocar de modo de participação (Mundo/Caos/Observador) 5 vezes no total.','◇','mode_changes_5'),
  ('espectador_profissional','rare',84,'Acumular 100 horas de presença ativa qualificada mantendo o modo Observador sem posts.','★','observer_100h_no_posts'),
  ('nativo_do_mundo','rare',85,'Publicar 100 posts estando ativo no modo Mundo.','★','posts_in_world_100'),
  ('general_do_caos','rare',86,'Publicar 100 posts estando ativo no modo Caos.','★','posts_in_chaos_100'),
  ('trimestre_de_sobrevivencia','uncommon',87,'Conta completar 90 dias desde a criação.','◇','age_90d'),
  ('veterano_de_meia_tigela','rare',88,'Conta completar 180 dias desde a criação.','★','age_180d'),
  ('primeiro_ciclo','rare',89,'Conta completar 365 dias desde a criação.','★','age_365d'),
  ('duas_voltas','epic',90,'Conta completar 730 dias desde a criação.','✦','age_730d'),
  ('aniversariante_do_fluxo','event',91,'Registrar atividade ativa na data comemorativa de aniversário da rede.','✧','network_anniversary_activity'),
  ('vigilante_do_fim_do_ano','event',92,'Publicar um post ou mensagem na Praça entre 23:30 de 31/12 e 00:30 de 01/01.','✧','new_year_post'),
  ('madrugador_de_domingo','uncommon',93,'Registrar atividade/post entre 06:00 e 08:00 em um domingo.','◇','sunday_morning_activity'),
  ('detector_de_feriado','event',94,'Registrar atividade ativa em pelo menos 3 feriados nacionais no mesmo ano.','✧','holidays_3_same_year'),
  ('abalo_sismico','rare',95,'Publicar post/resposta em período registrado de instabilidade de rede (latência > 3000ms).','★','disabled_no_instability_log'),
  ('mare_de_reacoes','rare',96,'Receber pelo menos uma reação de cada um dos 8 tipos em uma única publicação.','★','post_all_8_reactions'),
  ('voz_ecoante','epic',97,'Post próprio receber respostas de pelo menos 30 usuários distintos.','✦','post_distinct_responders_30'),
  ('equilibrio_instavel','rare',98,'Receber exatamente o mesmo número de `isso_prestou` e `li_me_arrependi` em post (mín. 15 cada).','★','post_balanced_reactions_15'),
  ('madrugada_em_claro','epic',99,'Presença ativa qualificada entre 02:00 e 05:00 por 4 noites consecutivas.','✦','night_presence_4_nights'),
  ('cidadao_do_avesso','epic',100,'Ter pelo menos 50 outros emblemas do catálogo desbloqueados na conta.','✦','badges_ge_50_others')
) as s(slug,rarity,adopted_number,criteria,glyph,rule)
join public.badges b on b.slug = s.slug
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  asset_path = excluded.asset_path,
  rarity = excluded.rarity,
  tradable = excluded.tradable,
  soulbound = excluded.soulbound,
  active = excluded.active,
  sort_order = excluded.sort_order,
  badge_id = excluded.badge_id,
  metadata = excluded.metadata;

-- ---------------------------------------------------------------------------
-- 5. Concessão idempotente (server-side apenas; nunca exposta ao cliente)
-- ---------------------------------------------------------------------------
create or replace function public.avesso_grant_badge(
  p_user_id uuid,
  p_badge_slug text,
  p_source text default 'auto:evaluate',
  p_metadata jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_badge_id uuid;
  v_inserted boolean := false;
begin
  if p_user_id is null or p_badge_slug is null then return false; end if;
  select id into v_badge_id
  from public.badges
  where slug = p_badge_slug and active = true;
  if v_badge_id is null then return false; end if;
  insert into public.user_badges (user_id, badge_id, source, metadata)
  values (p_user_id, v_badge_id, coalesce(p_source, 'auto:evaluate'), coalesce(p_metadata, '{}'::jsonb))
  on conflict (user_id, badge_id) do nothing
  returning true into v_inserted;
  return coalesce(v_inserted, false);
end;
$$;
revoke all on function public.avesso_grant_badge(uuid, text, text, jsonb) from public, anon, authenticated;
comment on function public.avesso_grant_badge(uuid, text, text, jsonb) is
  'AVESSO emblemas: concede um emblema se o usuário ainda não o tem (idempotente). source=auto:<regra>, metadata com evidência. Só triggers/servidor; o trigger de user_badges sincroniza o inventário.';

-- ---------------------------------------------------------------------------
-- 6. Helpers do avaliador (server-side apenas)
-- ---------------------------------------------------------------------------
create or replace function public.avesso_mode_at(p_user_id uuid, p_at timestamptz)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(
    (select h.mode from public.avesso_mode_history h
     where h.user_id = p_user_id and h.changed_at <= p_at
     order by h.changed_at desc limit 1),
    (select w.participation_mode from public.user_world_preferences w
     where w.user_id = p_user_id),
    'world');
$$;
revoke all on function public.avesso_mode_at(uuid, timestamptz) from public, anon, authenticated;
comment on function public.avesso_mode_at(uuid, timestamptz) is
  'AVESSO emblemas #80-#86: modo de participação vigente num instante (log de histórico; fallback: modo atual; default world).';

create or replace function public.avesso_concurrent_users(p_at timestamptz)
returns integer
language sql
stable
security definer
set search_path to ''
as $$
  select count(distinct s.user_id)::integer
  from public.avesso_activity_sessions s
  where s.started_at <= p_at
    and s.last_heartbeat_at >= p_at - interval '5 minutes'
    and (s.ended_at is null or s.ended_at >= p_at);
$$;
revoke all on function public.avesso_concurrent_users(timestamptz) from public, anon, authenticated;
comment on function public.avesso_concurrent_users(timestamptz) is
  'AVESSO emblemas #47: usuários distintos com sessão de presença viva num instante (heartbeat nos últimos 5 min).';

-- ---------------------------------------------------------------------------
-- 7. Avaliador (server-side apenas; #100 por último)
--    Regras #17 (sem tag) e #95 (sem log de instabilidade) NÃO estão aqui:
--    desabilitadas (ver cabeçalho). #47 é avaliada no trigger de plaza
--    (momento da mensagem) e no backfill, não aqui.
-- ---------------------------------------------------------------------------
create or replace function public.avesso_evaluate_badges(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_owned text[];
  v_granted integer := 0;
  v_profile record;
  v_beta_cutoff timestamptz;
  v_anniv_month integer;
  v_anniv_day integer;
  v_network_start timestamptz;
  v_posts integer := 0;
  v_posts_short integer := 0;
  v_posts_long boolean := false;
  v_responses integer := 0;
  v_response_users integer := 0;
  v_plaza integer := 0;
  v_plaza_days integer := 0;
  v_plaza_from integer := 0;
  v_plaza_to integer := 0;
  v_plaza_threads_5 integer := 0;
  v_plaza_10_120 boolean := false;
  v_friends integer := 0;
  v_cumplice boolean := false;
  v_dm_sent integer := 0;
  v_dm_recipients integer := 0;
  v_dm_pair_max integer := 0;
  v_rg_infelizmente_gostei integer := 0;
  v_rg_isso_prestou integer := 0;
  v_rg_salvaria_disquete integer := 0;
  v_rg_modem_aprovou integer := 0;
  v_rg_humano_detectado integer := 0;
  v_rg_li_me_arrependi integer := 0;
  v_rg_infelizmente_concordo integer := 0;
  v_rg_pane_mas_gostei integer := 0;
  v_rr_infelizmente_gostei integer := 0;
  v_rr_isso_prestou integer := 0;
  v_rr_salvaria_disquete integer := 0;
  v_rr_modem_aprovou integer := 0;
  v_rr_humano_detectado integer := 0;
  v_rr_li_me_arrependi integer := 0;
  v_rr_infelizmente_concordo integer := 0;
  v_rr_pane_mas_gostei integer := 0;
  v_stories integer := 0;
  v_stories_24h boolean := false;
  v_story_eng integer := 0;
  v_photos integer := 0;
  v_guest_given integer := 0;
  v_guest_received integer := 0;
  v_presence_total bigint := 0;
  v_presence_days_10min integer := 0;
  v_streak_max integer := 0;
  v_presence_10h_24h boolean := false;
  v_night_posts integer := 0;
  v_return_30d boolean := false;
  v_newyear boolean := false;
  v_sunday_morning boolean := false;
  v_holidays_max integer := 0;
  v_night_streak integer := 0;
  v_anniversary_activity boolean := false;
  v_mode_days_observer integer := 0;
  v_mode_days_world integer := 0;
  v_mode_days_chaos integer := 0;
  v_mode_changes integer := 0;
  v_observer_seconds bigint := 0;
  v_observer_posts integer := 0;
  v_posts_world integer := 0;
  v_posts_chaos integer := 0;
  v_age_days integer := 0;
  v_velho_chico boolean := false;
  v_sistema boolean := false;
  v_post_50_replies boolean := false;
  v_post_all_8 boolean := false;
  v_post_30_responders boolean := false;
  v_post_balanced boolean := false;
  v_cidadao_id uuid;
  v_badges_others integer := 0;
begin
  if p_user_id is null then return 0; end if;

  select p.created_at, p.bio, p.avatar_url, p.profile_wallpaper, p.onboarding_completed_at
    into v_profile
  from public.profiles p where p.id = p_user_id;
  if not found then return 0; end if;

  select s.beta_cutoff, s.network_anniversary_month, s.network_anniversary_day
    into v_beta_cutoff, v_anniv_month, v_anniv_day
  from public.avesso_badge_settings s where s.id = 'global';
  select min(p.created_at) into v_network_start from public.profiles p;
  if v_anniv_month is null or v_anniv_day is null then
    v_anniv_month := extract(month from v_network_start)::integer;
    v_anniv_day := extract(day from v_network_start)::integer;
  end if;
  v_age_days := floor(extract(epoch from (now() - v_profile.created_at)) / 86400)::integer;

  select coalesce(array_agg(b.slug), '{}'::text[]) into v_owned
  from public.user_badges ub
  join public.badges b on b.id = ub.badge_id
  where ub.user_id = p_user_id;

  -- Posts / respostas
  select count(*) into v_posts from public.posts p where p.author_id = p_user_id;
  select count(*) into v_posts_short from public.posts p
    where p.author_id = p_user_id and char_length(btrim(p.body)) <= 15;
  select exists(select 1 from public.posts p
    where p.author_id = p_user_id and char_length(p.body) > 2000) into v_posts_long;
  select count(*) into v_responses
  from public.responses r join public.posts p on p.id = r.post_id
  where r.author_id = p_user_id and p.author_id <> p_user_id;
  select count(distinct p.author_id) into v_response_users
  from public.responses r join public.posts p on p.id = r.post_id
  where r.author_id = p_user_id and p.author_id <> p_user_id;

  -- Praça
  select count(*) into v_plaza from public.plaza_messages m
    where m.user_id = p_user_id and m.character_id is null;
  select count(distinct (m.created_at at time zone 'UTC')::date) into v_plaza_days
  from public.plaza_messages m
  where m.user_id = p_user_id and m.character_id is null;
  select count(distinct r.user_id) into v_plaza_from
  from public.plaza_messages r join public.plaza_messages m on m.id = r.reply_to
  where m.user_id = p_user_id and r.user_id is not null and r.user_id <> p_user_id;
  select count(distinct m.user_id) into v_plaza_to
  from public.plaza_messages r join public.plaza_messages m on m.id = r.reply_to
  where r.user_id = p_user_id and m.user_id is not null and m.user_id <> p_user_id;
  select count(*) into v_plaza_threads_5
  from (
    select m.id from public.plaza_messages m
    where m.user_id = p_user_id and m.character_id is null and m.reply_to is null
      and (select count(*) from public.plaza_messages r where r.reply_to = m.id) >= 5
  ) t;
  select exists(
    select 1 from (
      select m.created_at, lag(m.created_at, 9) over (order by m.created_at) as c9
      from public.plaza_messages m
      where m.user_id = p_user_id and m.character_id is null
    ) w where w.created_at - w.c9 < interval '120 seconds'
  ) into v_plaza_10_120;

  -- Amizades / DMs
  select count(distinct case when f.requester_id = p_user_id then f.addressee_id else f.requester_id end)
    into v_friends
  from public.friendships f
  where f.status = 'accepted' and (f.requester_id = p_user_id or f.addressee_id = p_user_id);
  select exists(
    select 1 from public.friendships f
    cross join lateral (
      select case when f.requester_id = p_user_id then f.addressee_id else f.requester_id end as peer
    ) pp
    where f.status = 'accepted' and (f.requester_id = p_user_id or f.addressee_id = p_user_id)
      and f.updated_at <= now() - interval '14 days'
      and (select count(*) from public.direct_messages d
           where d.sender_id = p_user_id and d.recipient_id = pp.peer
             and d.deleted_at is null and d.message_kind <> 'deleted') >= 10
      and (select count(*) from public.direct_messages d
           where d.sender_id = pp.peer and d.recipient_id = p_user_id
             and d.deleted_at is null and d.message_kind <> 'deleted') >= 10
  ) into v_cumplice;
  select count(*) into v_dm_sent from public.direct_messages d
    where d.sender_id = p_user_id and d.deleted_at is null and d.message_kind <> 'deleted';
  select count(distinct d.recipient_id) into v_dm_recipients from public.direct_messages d
    where d.sender_id = p_user_id and d.deleted_at is null and d.message_kind <> 'deleted';
  select coalesce(max(cnt), 0) into v_dm_pair_max
  from (
    select count(*) as cnt from public.direct_messages d
    where (d.sender_id = p_user_id or d.recipient_id = p_user_id)
      and d.deleted_at is null and d.message_kind <> 'deleted'
    group by least(d.sender_id, d.recipient_id), greatest(d.sender_id, d.recipient_id)
  ) t;

  -- Reações dadas / recebidas (posts)
  select
    count(*) filter (where r.reaction = 'infelizmente_gostei'),
    count(*) filter (where r.reaction = 'isso_prestou'),
    count(*) filter (where r.reaction = 'salvaria_disquete'),
    count(*) filter (where r.reaction = 'modem_aprovou'),
    count(*) filter (where r.reaction = 'humano_detectado'),
    count(*) filter (where r.reaction = 'li_me_arrependi'),
    count(*) filter (where r.reaction = 'infelizmente_concordo'),
    count(*) filter (where r.reaction = 'pane_mas_gostei')
  into v_rg_infelizmente_gostei, v_rg_isso_prestou, v_rg_salvaria_disquete, v_rg_modem_aprovou,
       v_rg_humano_detectado, v_rg_li_me_arrependi, v_rg_infelizmente_concordo, v_rg_pane_mas_gostei
  from public.post_reactions r where r.user_id = p_user_id;
  select
    count(*) filter (where r.reaction = 'infelizmente_gostei'),
    count(*) filter (where r.reaction = 'isso_prestou'),
    count(*) filter (where r.reaction = 'salvaria_disquete'),
    count(*) filter (where r.reaction = 'modem_aprovou'),
    count(*) filter (where r.reaction = 'humano_detectado'),
    count(*) filter (where r.reaction = 'li_me_arrependi'),
    count(*) filter (where r.reaction = 'infelizmente_concordo'),
    count(*) filter (where r.reaction = 'pane_mas_gostei')
  into v_rr_infelizmente_gostei, v_rr_isso_prestou, v_rr_salvaria_disquete, v_rr_modem_aprovou,
       v_rr_humano_detectado, v_rr_li_me_arrependi, v_rr_infelizmente_concordo, v_rr_pane_mas_gostei
  from public.post_reactions r join public.posts p on p.id = r.post_id
  where p.author_id = p_user_id;

  -- Stories / álbum / recados
  select count(*) into v_stories from public.stories s where s.author_id = p_user_id;
  select exists(
    select 1 from public.stories s1 where s1.author_id = p_user_id
      and (select count(*) from public.stories s2 where s2.author_id = p_user_id
           and s2.created_at >= s1.created_at
           and s2.created_at < s1.created_at + interval '24 hours') >= 5
  ) into v_stories_24h;
  select
    (select count(*) from public.story_reactions r join public.stories s on s.id = r.story_id
     where r.user_id = p_user_id and s.author_id <> p_user_id)
    + (select count(*) from public.story_comments c join public.stories s on s.id = c.story_id
     where c.user_id = p_user_id and s.author_id <> p_user_id)
  into v_story_eng;
  select count(*) into v_photos from public.profile_photos ph where ph.user_id = p_user_id;
  select count(*) into v_guest_given from public.guestbook_entries g
    where g.author_id = p_user_id and g.profile_id <> p_user_id;
  select count(*) into v_guest_received from public.guestbook_entries g
    where g.profile_id = p_user_id and g.author_id <> p_user_id;

  -- Presença
  select coalesce(sum(s.qualified_seconds), 0) into v_presence_total
  from public.avesso_activity_sessions s where s.user_id = p_user_id;
  select count(*) into v_presence_days_10min
  from (
    select (s.started_at at time zone 'UTC')::date as d
    from public.avesso_activity_sessions s where s.user_id = p_user_id
    group by 1 having sum(s.qualified_seconds) >= 600
  ) t;
  select coalesce(max(cnt), 0) into v_streak_max
  from (
    select grp, count(*) as cnt
    from (
      select d, (d - (row_number() over (order by d))::integer) as grp
      from (
        select (s.started_at at time zone 'UTC')::date as d
        from public.avesso_activity_sessions s where s.user_id = p_user_id
        group by 1 having sum(s.qualified_seconds) >= 60
      ) days
    ) ranked
    group by grp
  ) streaks;
  select exists(
    select 1 from public.avesso_activity_sessions s1
    where s1.user_id = p_user_id
      and (select coalesce(sum(s2.qualified_seconds), 0)
           from public.avesso_activity_sessions s2
           where s2.user_id = p_user_id
             and s2.started_at >= s1.started_at
             and s2.started_at < s1.started_at + interval '24 hours') >= 36000
  ) into v_presence_10h_24h;

  -- Noite / retorno / datas
  select
    (select count(*) from public.posts p where p.author_id = p_user_id
       and extract(hour from (p.created_at at time zone 'America/Sao_Paulo')) between 1 and 4)
    + (select count(*) from public.responses r where r.author_id = p_user_id
       and extract(hour from (r.created_at at time zone 'America/Sao_Paulo')) between 1 and 4)
    + (select count(*) from public.plaza_messages m
       where m.user_id = p_user_id and m.character_id is null
       and extract(hour from (m.created_at at time zone 'America/Sao_Paulo')) between 1 and 4)
  into v_night_posts;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and not exists (select 1 from public.avesso_activity_sessions s
           where s.user_id = p_user_id and s.qualified_seconds > 0
             and s.started_at >= p.created_at - interval '30 days' and s.started_at < p.created_at)
      and not exists (select 1 from public.posts p2 where p2.author_id = p_user_id
           and p2.created_at >= p.created_at - interval '30 days' and p2.created_at < p.created_at)
      and not exists (select 1 from public.responses r where r.author_id = p_user_id
           and r.created_at >= p.created_at - interval '30 days' and r.created_at < p.created_at)
      and not exists (select 1 from public.plaza_messages pm where pm.user_id = p_user_id
           and pm.created_at >= p.created_at - interval '30 days' and pm.created_at < p.created_at)
      and not exists (select 1 from public.direct_messages d
           where (d.sender_id = p_user_id or d.recipient_id = p_user_id)
             and d.created_at >= p.created_at - interval '30 days' and d.created_at < p.created_at)
      and (exists (select 1 from public.avesso_activity_sessions s
             where s.user_id = p_user_id and s.started_at < p.created_at - interval '30 days')
           or exists (select 1 from public.posts p3 where p3.author_id = p_user_id
             and p3.created_at < p.created_at - interval '30 days'))
  ) into v_return_30d;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and ((extract(month from (p.created_at at time zone 'America/Sao_Paulo')) = 12
            and extract(day from (p.created_at at time zone 'America/Sao_Paulo')) = 31
            and (p.created_at at time zone 'America/Sao_Paulo')::time >= time '23:30')
        or (extract(month from (p.created_at at time zone 'America/Sao_Paulo')) = 1
            and extract(day from (p.created_at at time zone 'America/Sao_Paulo')) = 1
            and (p.created_at at time zone 'America/Sao_Paulo')::time <= time '00:30'))
    union all
    select 1 from public.plaza_messages m where m.user_id = p_user_id and m.character_id is null
      and ((extract(month from (m.created_at at time zone 'America/Sao_Paulo')) = 12
            and extract(day from (m.created_at at time zone 'America/Sao_Paulo')) = 31
            and (m.created_at at time zone 'America/Sao_Paulo')::time >= time '23:30')
        or (extract(month from (m.created_at at time zone 'America/Sao_Paulo')) = 1
            and extract(day from (m.created_at at time zone 'America/Sao_Paulo')) = 1
            and (m.created_at at time zone 'America/Sao_Paulo')::time <= time '00:30'))
  ) into v_newyear;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and extract(dow from (p.created_at at time zone 'America/Sao_Paulo')) = 0
      and (p.created_at at time zone 'America/Sao_Paulo')::time >= time '06:00'
      and (p.created_at at time zone 'America/Sao_Paulo')::time < time '08:00'
    union all
    select 1 from public.plaza_messages m where m.user_id = p_user_id and m.character_id is null
      and extract(dow from (m.created_at at time zone 'America/Sao_Paulo')) = 0
      and (m.created_at at time zone 'America/Sao_Paulo')::time >= time '06:00'
      and (m.created_at at time zone 'America/Sao_Paulo')::time < time '08:00'
    union all
    select 1 from public.responses r where r.author_id = p_user_id
      and extract(dow from (r.created_at at time zone 'America/Sao_Paulo')) = 0
      and (r.created_at at time zone 'America/Sao_Paulo')::time >= time '06:00'
      and (r.created_at at time zone 'America/Sao_Paulo')::time < time '08:00'
    union all
    select 1 from public.avesso_activity_sessions s
    where s.user_id = p_user_id and s.qualified_seconds > 0
      and exists (
        select 1 from generate_series(
          date_trunc('day', s.started_at at time zone 'America/Sao_Paulo'),
          date_trunc('day', coalesce(s.ended_at, s.last_heartbeat_at) at time zone 'America/Sao_Paulo'),
          interval '1 day') gs
        where extract(dow from gs) = 0
          and greatest(0, extract(epoch from (
            least(coalesce(s.ended_at, s.last_heartbeat_at), (gs::date + time '08:00') at time zone 'America/Sao_Paulo')
            - greatest(s.started_at, (gs::date + time '06:00') at time zone 'America/Sao_Paulo')))) >= 60
      )
  ) into v_sunday_morning;
  select coalesce(max(cnt), 0) into v_holidays_max
  from (
    select extract(year from d)::integer as y, count(*) as cnt
    from (
      select distinct (s.started_at at time zone 'America/Sao_Paulo')::date as d
      from public.avesso_activity_sessions s
      where s.user_id = p_user_id and s.qualified_seconds > 0
        and to_char((s.started_at at time zone 'America/Sao_Paulo'), 'MM-DD')
          in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','12-25')
    ) h
    group by y
  ) t;
  select coalesce(max(cnt), 0) into v_night_streak
  from (
    select grp, count(*) as cnt
    from (
      select d, (d - (row_number() over (order by d))::integer) as grp
      from (
        select distinct gs::date as d
        from public.avesso_activity_sessions s,
          generate_series(
            date_trunc('day', s.started_at at time zone 'America/Sao_Paulo'),
            date_trunc('day', coalesce(s.ended_at, s.last_heartbeat_at) at time zone 'America/Sao_Paulo'),
            interval '1 day') gs
        where s.user_id = p_user_id and s.qualified_seconds >= 600
          and greatest(0, extract(epoch from (
            least(coalesce(s.ended_at, s.last_heartbeat_at), (gs::date + time '05:00') at time zone 'America/Sao_Paulo')
            - greatest(s.started_at, (gs::date + time '02:00') at time zone 'America/Sao_Paulo')))) >= 3600
      ) nights
    ) ranked
    group by grp
  ) streaks;
  select exists(
    select 1 from public.avesso_activity_sessions s
    where s.user_id = p_user_id and s.qualified_seconds > 0
      and extract(month from (s.started_at at time zone 'America/Sao_Paulo')) = v_anniv_month
      and extract(day from (s.started_at at time zone 'America/Sao_Paulo')) = v_anniv_day
  ) into v_anniversary_activity;

  -- Modos (log avesso_mode_history)
  select
    count(distinct d) filter (where i.mode = 'observer'),
    count(distinct d) filter (where i.mode = 'world'),
    count(distinct d) filter (where i.mode = 'chaos')
  into v_mode_days_observer, v_mode_days_world, v_mode_days_chaos
  from (
    select generate_series(
      date_trunc('day', iv.start_utc), date_trunc('day', iv.end_utc), interval '1 day')::date as d,
      iv.mode
    from (
      select h.mode,
        h.changed_at at time zone 'UTC' as start_utc,
        coalesce(lead(h.changed_at) over (order by h.changed_at), now()) at time zone 'UTC' as end_utc
      from public.avesso_mode_history h where h.user_id = p_user_id
    ) iv
  ) i;
  select greatest(count(*) - 1, 0) into v_mode_changes
  from public.avesso_mode_history h where h.user_id = p_user_id;
  select coalesce(sum(s.qualified_seconds), 0) into v_observer_seconds
  from public.avesso_activity_sessions s
  where s.user_id = p_user_id
    and public.avesso_mode_at(p_user_id, s.started_at) = 'observer';
  select
    (select count(*) from public.posts p where p.author_id = p_user_id
       and public.avesso_mode_at(p_user_id, p.created_at) = 'observer')
    + (select count(*) from public.responses r where r.author_id = p_user_id
       and public.avesso_mode_at(p_user_id, r.created_at) = 'observer')
    + (select count(*) from public.plaza_messages m where m.user_id = p_user_id and m.character_id is null
       and public.avesso_mode_at(p_user_id, m.created_at) = 'observer')
  into v_observer_posts;
  select count(*) into v_posts_world from public.posts p
    where p.author_id = p_user_id and public.avesso_mode_at(p_user_id, p.created_at) = 'world';
  select count(*) into v_posts_chaos from public.posts p
    where p.author_id = p_user_id and public.avesso_mode_at(p_user_id, p.created_at) = 'chaos';

  -- Personas (#23/#24) e flags por post
  select exists(
    select 1 from public.plaza_messages r
    join public.profiles pr on pr.id = r.user_id
    join public.plaza_messages m on m.id = r.reply_to
    where m.user_id = p_user_id and pr.handle = 'velho_chico'
  ) into v_velho_chico;
  select exists(
    select 1 from public.responses r
    join public.posts p on p.id = r.post_id
    join public.profiles pr on pr.id = r.author_id
    where p.author_id = p_user_id and pr.handle = 'sistema'
  ) into v_sistema;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and (select count(*) from public.responses r where r.post_id = p.id and r.author_id <> p.author_id) >= 50
  ) into v_post_50_replies;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and (select count(distinct r.reaction) from public.post_reactions r where r.post_id = p.id) = 8
  ) into v_post_all_8;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and (select count(distinct r.author_id) from public.responses r
           where r.post_id = p.id and r.author_id <> p.author_id) >= 30
  ) into v_post_30_responders;
  select exists(
    select 1 from public.posts p where p.author_id = p_user_id
      and (select count(*) from public.post_reactions r where r.post_id = p.id and r.reaction = 'isso_prestou') >= 15
      and (select count(*) from public.post_reactions r where r.post_id = p.id and r.reaction = 'isso_prestou')
        = (select count(*) from public.post_reactions r where r.post_id = p.id and r.reaction = 'li_me_arrependi')
  ) into v_post_balanced;

  -- Regras #1-#50 (ordem do catálogo; #17 desabilitada, #47 no trigger)
  if not ('primeira_dobra' = any(v_owned)) and v_beta_cutoff is not null and v_profile.created_at < v_beta_cutoff then
    if public.avesso_grant_badge(p_user_id,'primeira_dobra','auto:beta_cutoff',jsonb_build_object('created_at',v_profile.created_at)) then v_owned:=array_append(v_owned,'primeira_dobra'); v_granted:=v_granted+1; end if;
  end if;
  if not ('boas_vindas_do_sistema' = any(v_owned)) and v_profile.onboarding_completed_at is not null then
    if public.avesso_grant_badge(p_user_id,'boas_vindas_do_sistema','auto:onboarding_done',jsonb_build_object('completed_at',v_profile.onboarding_completed_at)) then v_owned:=array_append(v_owned,'boas_vindas_do_sistema'); v_granted:=v_granted+1; end if;
  end if;
  if not ('presenca_real' = any(v_owned)) and v_presence_days_10min >= 7 then
    if public.avesso_grant_badge(p_user_id,'presenca_real','auto:presence_days_7_10min',jsonb_build_object('days',v_presence_days_10min)) then v_owned:=array_append(v_owned,'presenca_real'); v_granted:=v_granted+1; end if;
  end if;
  if not ('voz_da_praca' = any(v_owned)) and v_plaza >= 10 and v_plaza_days >= 5 and v_plaza_from >= 3 and v_plaza_to >= 3 then
    if public.avesso_grant_badge(p_user_id,'voz_da_praca','auto:plaza_reciprocal',jsonb_build_object('messages',v_plaza,'days',v_plaza_days,'replies_from',v_plaza_from,'replies_to',v_plaza_to)) then v_owned:=array_append(v_owned,'voz_da_praca'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cumplice_de_verdade' = any(v_owned)) and v_cumplice then
    if public.avesso_grant_badge(p_user_id,'cumplice_de_verdade','auto:friendship_14d_dm10',jsonb_build_object('friendship_14d_dm10',true)) then v_owned:=array_append(v_owned,'cumplice_de_verdade'); v_granted:=v_granted+1; end if;
  end if;
  if not ('primeira_publicacao' = any(v_owned)) and v_posts >= 1 then
    if public.avesso_grant_badge(p_user_id,'primeira_publicacao','auto:posts_ge_1',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'primeira_publicacao'); v_granted:=v_granted+1; end if;
  end if;
  if not ('mes_inteiro' = any(v_owned)) and v_presence_days_10min >= 30 then
    if public.avesso_grant_badge(p_user_id,'mes_inteiro','auto:presence_days_30_10min',jsonb_build_object('days',v_presence_days_10min)) then v_owned:=array_append(v_owned,'mes_inteiro'); v_granted:=v_granted+1; end if;
  end if;
  if not ('meio_ano_aqui' = any(v_owned)) and v_presence_days_10min >= 180 then
    if public.avesso_grant_badge(p_user_id,'meio_ano_aqui','auto:presence_days_180_10min',jsonb_build_object('days',v_presence_days_10min)) then v_owned:=array_append(v_owned,'meio_ano_aqui'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cem_horas' = any(v_owned)) and v_presence_total >= 360000 then
    if public.avesso_grant_badge(p_user_id,'cem_horas','auto:presence_total_100h',jsonb_build_object('qualified_seconds',v_presence_total)) then v_owned:=array_append(v_owned,'cem_horas'); v_granted:=v_granted+1; end if;
  end if;
  if not ('mil_publicacoes' = any(v_owned)) and v_posts >= 1000 then
    if public.avesso_grant_badge(p_user_id,'mil_publicacoes','auto:posts_ge_1000',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'mil_publicacoes'); v_granted:=v_granted+1; end if;
  end if;
  if not ('primeira_resposta' = any(v_owned)) and v_responses >= 1 then
    if public.avesso_grant_badge(p_user_id,'primeira_resposta','auto:responses_ge_1',jsonb_build_object('responses',v_responses)) then v_owned:=array_append(v_owned,'primeira_resposta'); v_granted:=v_granted+1; end if;
  end if;
  if not ('conversa_fiada' = any(v_owned)) and v_response_users >= 10 then
    if public.avesso_grant_badge(p_user_id,'conversa_fiada','auto:responses_distinct_users_10',jsonb_build_object('users',v_response_users)) then v_owned:=array_append(v_owned,'conversa_fiada'); v_granted:=v_granted+1; end if;
  end if;
  if not ('eco_da_praca' = any(v_owned)) and v_plaza >= 250 then
    if public.avesso_grant_badge(p_user_id,'eco_da_praca','auto:plaza_ge_250',jsonb_build_object('messages',v_plaza)) then v_owned:=array_append(v_owned,'eco_da_praca'); v_granted:=v_granted+1; end if;
  end if;
  if not ('recado_deixado' = any(v_owned)) and v_guest_given >= 1 then
    if public.avesso_grant_badge(p_user_id,'recado_deixado','auto:guestbook_given_ge_1',jsonb_build_object('given',v_guest_given)) then v_owned:=array_append(v_owned,'recado_deixado'); v_granted:=v_granted+1; end if;
  end if;
  if not ('detector_de_humanos' = any(v_owned)) and v_rg_humano_detectado >= 25 then
    if public.avesso_grant_badge(p_user_id,'detector_de_humanos','auto:reactions_given_humano_25',jsonb_build_object('given',v_rg_humano_detectado)) then v_owned:=array_append(v_owned,'detector_de_humanos'); v_granted:=v_granted+1; end if;
  end if;
  if not ('pane_apreciada' = any(v_owned)) and v_rg_pane_mas_gostei >= 25 then
    if public.avesso_grant_badge(p_user_id,'pane_apreciada','auto:reactions_given_pane_25',jsonb_build_object('given',v_rg_pane_mas_gostei)) then v_owned:=array_append(v_owned,'pane_apreciada'); v_granted:=v_granted+1; end if;
  end if;
  -- #17 primeiro_relato: DESABILITADO — não há categoria/tag de desabafo nos posts.
  if not ('canto_arrumado' = any(v_owned)) and nullif(btrim(coalesce(v_profile.bio,'')), '') is not null and v_profile.avatar_url is not null and v_profile.profile_wallpaper <> 'cidade-56k' then
    if public.avesso_grant_badge(p_user_id,'canto_arrumado','auto:profile_complete',jsonb_build_object('wallpaper',v_profile.profile_wallpaper)) then v_owned:=array_append(v_owned,'canto_arrumado'); v_granted:=v_granted+1; end if;
  end if;
  if not ('filho_da_noite' = any(v_owned)) and v_night_posts >= 1 then
    if public.avesso_grant_badge(p_user_id,'filho_da_noite','auto:night_activity_1',jsonb_build_object('night_posts',v_night_posts)) then v_owned:=array_append(v_owned,'filho_da_noite'); v_granted:=v_granted+1; end if;
  end if;
  if not ('escriba_da_madrugada' = any(v_owned)) and v_night_posts >= 30 then
    if public.avesso_grant_badge(p_user_id,'escriba_da_madrugada','auto:night_activity_30',jsonb_build_object('night_posts',v_night_posts)) then v_owned:=array_append(v_owned,'escriba_da_madrugada'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cacador_de_panes' = any(v_owned)) and v_rr_pane_mas_gostei >= 15 then
    if public.avesso_grant_badge(p_user_id,'cacador_de_panes','auto:reactions_received_pane_15',jsonb_build_object('received',v_rr_pane_mas_gostei)) then v_owned:=array_append(v_owned,'cacador_de_panes'); v_granted:=v_granted+1; end if;
  end if;
  if not ('ano_zero' = any(v_owned)) and v_network_start is not null and v_profile.created_at < v_network_start + interval '1 year' then
    if public.avesso_grant_badge(p_user_id,'ano_zero','auto:first_year',jsonb_build_object('created_at',v_profile.created_at,'network_start',v_network_start)) then v_owned:=array_append(v_owned,'ano_zero'); v_granted:=v_granted+1; end if;
  end if;
  if not ('conselho_do_velho_chico' = any(v_owned)) and v_velho_chico then
    if public.avesso_grant_badge(p_user_id,'conselho_do_velho_chico','auto:reply_from_velho_chico',jsonb_build_object('persona','velho_chico')) then v_owned:=array_append(v_owned,'conselho_do_velho_chico'); v_granted:=v_granted+1; end if;
  end if;
  if not ('audiencia_com_a_maquina' = any(v_owned)) and v_sistema then
    if public.avesso_grant_badge(p_user_id,'audiencia_com_a_maquina','auto:reply_from_sistema',jsonb_build_object('persona','sistema')) then v_owned:=array_append(v_owned,'audiencia_com_a_maquina'); v_granted:=v_granted+1; end if;
  end if;
  if not ('bateu_o_ponto' = any(v_owned)) and v_streak_max >= 7 then
    if public.avesso_grant_badge(p_user_id,'bateu_o_ponto','auto:streak_7',jsonb_build_object('streak_days',v_streak_max)) then v_owned:=array_append(v_owned,'bateu_o_ponto'); v_granted:=v_granted+1; end if;
  end if;
  if not ('fregues_do_fluxo' = any(v_owned)) and v_streak_max >= 30 then
    if public.avesso_grant_badge(p_user_id,'fregues_do_fluxo','auto:streak_30',jsonb_build_object('streak_days',v_streak_max)) then v_owned:=array_append(v_owned,'fregues_do_fluxo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('inquilino_do_avesso' = any(v_owned)) and v_streak_max >= 90 then
    if public.avesso_grant_badge(p_user_id,'inquilino_do_avesso','auto:streak_90',jsonb_build_object('streak_days',v_streak_max)) then v_owned:=array_append(v_owned,'inquilino_do_avesso'); v_granted:=v_granted+1; end if;
  end if;
  if not ('mobiliario_fixo' = any(v_owned)) and v_streak_max >= 365 then
    if public.avesso_grant_badge(p_user_id,'mobiliario_fixo','auto:streak_365',jsonb_build_object('streak_days',v_streak_max)) then v_owned:=array_append(v_owned,'mobiliario_fixo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('maratona_silenciosa' = any(v_owned)) and v_presence_10h_24h then
    if public.avesso_grant_badge(p_user_id,'maratona_silenciosa','auto:presence_10h_24h',jsonb_build_object('window','24h')) then v_owned:=array_append(v_owned,'maratona_silenciosa'); v_granted:=v_granted+1; end if;
  end if;
  if not ('retorno_nao_solicitado' = any(v_owned)) and v_return_30d then
    if public.avesso_grant_badge(p_user_id,'retorno_nao_solicitado','auto:return_after_30d',jsonb_build_object('gap_days',30)) then v_owned:=array_append(v_owned,'retorno_nao_solicitado'); v_granted:=v_granted+1; end if;
  end if;
  if not ('insistencia_cronica' = any(v_owned)) and v_presence_total >= 1800000 then
    if public.avesso_grant_badge(p_user_id,'insistencia_cronica','auto:presence_total_500h',jsonb_build_object('qualified_seconds',v_presence_total)) then v_owned:=array_append(v_owned,'insistencia_cronica'); v_granted:=v_granted+1; end if;
  end if;
  if not ('monologo_inicial' = any(v_owned)) and v_posts >= 10 then
    if public.avesso_grant_badge(p_user_id,'monologo_inicial','auto:posts_ge_10',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'monologo_inicial'); v_granted:=v_granted+1; end if;
  end if;
  if not ('discurso_do_palanque' = any(v_owned)) and v_posts >= 50 then
    if public.avesso_grant_badge(p_user_id,'discurso_do_palanque','auto:posts_ge_50',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'discurso_do_palanque'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cronista_do_cotidiano' = any(v_owned)) and v_posts >= 200 then
    if public.avesso_grant_badge(p_user_id,'cronista_do_cotidiano','auto:posts_ge_200',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'cronista_do_cotidiano'); v_granted:=v_granted+1; end if;
  end if;
  if not ('arquivista_do_caos' = any(v_owned)) and v_posts >= 500 then
    if public.avesso_grant_badge(p_user_id,'arquivista_do_caos','auto:posts_ge_500',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'arquivista_do_caos'); v_granted:=v_granted+1; end if;
  end if;
  if not ('rascunho_infinito' = any(v_owned)) and v_posts_long then
    if public.avesso_grant_badge(p_user_id,'rascunho_infinito','auto:post_gt_2000_chars',jsonb_build_object('chars',2000)) then v_owned:=array_append(v_owned,'rascunho_infinito'); v_granted:=v_granted+1; end if;
  end if;
  if not ('minimalista_compulsivo' = any(v_owned)) and v_posts_short >= 20 then
    if public.avesso_grant_badge(p_user_id,'minimalista_compulsivo','auto:posts_short_20',jsonb_build_object('short_posts',v_posts_short)) then v_owned:=array_append(v_owned,'minimalista_compulsivo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cabo_de_guerra' = any(v_owned)) and v_post_50_replies then
    if public.avesso_grant_badge(p_user_id,'cabo_de_guerra','auto:post_replies_50',jsonb_build_object('replies',50)) then v_owned:=array_append(v_owned,'cabo_de_guerra'); v_granted:=v_granted+1; end if;
  end if;
  if not ('arquivo_morto' = any(v_owned)) and v_posts >= 100 then
    if public.avesso_grant_badge(p_user_id,'arquivo_morto','auto:posts_ge_100',jsonb_build_object('posts',v_posts)) then v_owned:=array_append(v_owned,'arquivo_morto'); v_granted:=v_granted+1; end if;
  end if;
  if not ('passageiro_da_praca' = any(v_owned)) and v_plaza >= 1 then
    if public.avesso_grant_badge(p_user_id,'passageiro_da_praca','auto:plaza_ge_1',jsonb_build_object('messages',v_plaza)) then v_owned:=array_append(v_owned,'passageiro_da_praca'); v_granted:=v_granted+1; end if;
  end if;
  if not ('falador_de_esquina' = any(v_owned)) and v_plaza >= 100 then
    if public.avesso_grant_badge(p_user_id,'falador_de_esquina','auto:plaza_ge_100',jsonb_build_object('messages',v_plaza)) then v_owned:=array_append(v_owned,'falador_de_esquina'); v_granted:=v_granted+1; end if;
  end if;
  if not ('habitante_do_coreto' = any(v_owned)) and v_plaza >= 500 then
    if public.avesso_grant_badge(p_user_id,'habitante_do_coreto','auto:plaza_ge_500',jsonb_build_object('messages',v_plaza)) then v_owned:=array_append(v_owned,'habitante_do_coreto'); v_granted:=v_granted+1; end if;
  end if;
  if not ('voz_da_razao' = any(v_owned)) and v_plaza >= 2000 then
    if public.avesso_grant_badge(p_user_id,'voz_da_razao','auto:plaza_ge_2000',jsonb_build_object('messages',v_plaza)) then v_owned:=array_append(v_owned,'voz_da_razao'); v_granted:=v_granted+1; end if;
  end if;
  if not ('puxador_de_conversa' = any(v_owned)) and v_plaza_threads_5 >= 10 then
    if public.avesso_grant_badge(p_user_id,'puxador_de_conversa','auto:plaza_threads_10x5',jsonb_build_object('threads',v_plaza_threads_5)) then v_owned:=array_append(v_owned,'puxador_de_conversa'); v_granted:=v_granted+1; end if;
  end if;
  if not ('agente_do_debate' = any(v_owned)) and v_plaza_to >= 50 then
    if public.avesso_grant_badge(p_user_id,'agente_do_debate','auto:plaza_replied_users_50',jsonb_build_object('users',v_plaza_to)) then v_owned:=array_append(v_owned,'agente_do_debate'); v_granted:=v_granted+1; end if;
  end if;
  if not ('interferencia_na_linha' = any(v_owned)) and v_plaza_10_120 then
    if public.avesso_grant_badge(p_user_id,'interferencia_na_linha','auto:plaza_10_in_120s',jsonb_build_object('window_seconds',120)) then v_owned:=array_append(v_owned,'interferencia_na_linha'); v_granted:=v_granted+1; end if;
  end if;
  -- #47 assembleia_geral: só no trigger de plaza_messages / backfill.
  if not ('aperto_de_mao_criptografado' = any(v_owned)) and v_friends >= 1 then
    if public.avesso_grant_badge(p_user_id,'aperto_de_mao_criptografado','auto:friends_ge_1',jsonb_build_object('friends',v_friends)) then v_owned:=array_append(v_owned,'aperto_de_mao_criptografado'); v_granted:=v_granted+1; end if;
  end if;
  if not ('dupla_dinamica' = any(v_owned)) and v_friends >= 10 then
    if public.avesso_grant_badge(p_user_id,'dupla_dinamica','auto:friends_ge_10',jsonb_build_object('friends',v_friends)) then v_owned:=array_append(v_owned,'dupla_dinamica'); v_granted:=v_granted+1; end if;
  end if;
  if not ('rede_de_cobertura' = any(v_owned)) and v_friends >= 50 then
    if public.avesso_grant_badge(p_user_id,'rede_de_cobertura','auto:friends_ge_50',jsonb_build_object('friends',v_friends)) then v_owned:=array_append(v_owned,'rede_de_cobertura'); v_granted:=v_granted+1; end if;
  end if;
  if not ('sindicato_dos_cumplices' = any(v_owned)) and v_friends >= 150 then
    if public.avesso_grant_badge(p_user_id,'sindicato_dos_cumplices','auto:friends_ge_150',jsonb_build_object('friends',v_friends)) then v_owned:=array_append(v_owned,'sindicato_dos_cumplices'); v_granted:=v_granted+1; end if;
  end if;
  if not ('sussurro_no_escuro' = any(v_owned)) and v_dm_sent >= 1 then
    if public.avesso_grant_badge(p_user_id,'sussurro_no_escuro','auto:dms_sent_ge_1',jsonb_build_object('sent',v_dm_sent)) then v_owned:=array_append(v_owned,'sussurro_no_escuro'); v_granted:=v_granted+1; end if;
  end if;
  if not ('conversa_de_canto' = any(v_owned)) and v_dm_pair_max >= 500 then
    if public.avesso_grant_badge(p_user_id,'conversa_de_canto','auto:dms_pair_500',jsonb_build_object('pair_max',v_dm_pair_max)) then v_owned:=array_append(v_owned,'conversa_de_canto'); v_granted:=v_granted+1; end if;
  end if;
  if not ('correspondente_oculto' = any(v_owned)) and v_dm_recipients >= 20 then
    if public.avesso_grant_badge(p_user_id,'correspondente_oculto','auto:dms_recipients_20',jsonb_build_object('recipients',v_dm_recipients)) then v_owned:=array_append(v_owned,'correspondente_oculto'); v_granted:=v_granted+1; end if;
  end if;
  if not ('confidente_maximo' = any(v_owned)) and v_dm_sent >= 10000 then
    if public.avesso_grant_badge(p_user_id,'confidente_maximo','auto:dms_sent_ge_10000',jsonb_build_object('sent',v_dm_sent)) then v_owned:=array_append(v_owned,'confidente_maximo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('amargura_sincera' = any(v_owned)) and v_rg_infelizmente_gostei >= 50 then
    if public.avesso_grant_badge(p_user_id,'amargura_sincera','auto:reactions_given_infelizmente_gostei_50',jsonb_build_object('given',v_rg_infelizmente_gostei)) then v_owned:=array_append(v_owned,'amargura_sincera'); v_granted:=v_granted+1; end if;
  end if;
  if not ('selo_de_utilidade' = any(v_owned)) and v_rg_isso_prestou >= 50 then
    if public.avesso_grant_badge(p_user_id,'selo_de_utilidade','auto:reactions_given_isso_prestou_50',jsonb_build_object('given',v_rg_isso_prestou)) then v_owned:=array_append(v_owned,'selo_de_utilidade'); v_granted:=v_granted+1; end if;
  end if;
  if not ('preservador_analogico' = any(v_owned)) and v_rg_salvaria_disquete >= 50 then
    if public.avesso_grant_badge(p_user_id,'preservador_analogico','auto:reactions_given_salvaria_disquete_50',jsonb_build_object('given',v_rg_salvaria_disquete)) then v_owned:=array_append(v_owned,'preservador_analogico'); v_granted:=v_granted+1; end if;
  end if;
  if not ('velocidade_de_conexao' = any(v_owned)) and v_rg_modem_aprovou >= 50 then
    if public.avesso_grant_badge(p_user_id,'velocidade_de_conexao','auto:reactions_given_modem_aprovou_50',jsonb_build_object('given',v_rg_modem_aprovou)) then v_owned:=array_append(v_owned,'velocidade_de_conexao'); v_granted:=v_granted+1; end if;
  end if;
  if not ('capturador_de_carbono' = any(v_owned)) and v_rg_humano_detectado >= 50 then
    if public.avesso_grant_badge(p_user_id,'capturador_de_carbono','auto:reactions_given_humano_detectado_50',jsonb_build_object('given',v_rg_humano_detectado)) then v_owned:=array_append(v_owned,'capturador_de_carbono'); v_granted:=v_granted+1; end if;
  end if;
  if not ('remorso_literario' = any(v_owned)) and v_rg_li_me_arrependi >= 50 then
    if public.avesso_grant_badge(p_user_id,'remorso_literario','auto:reactions_given_li_me_arrependi_50',jsonb_build_object('given',v_rg_li_me_arrependi)) then v_owned:=array_append(v_owned,'remorso_literario'); v_granted:=v_granted+1; end if;
  end if;
  if not ('concordancia_dolorosa' = any(v_owned)) and v_rg_infelizmente_concordo >= 50 then
    if public.avesso_grant_badge(p_user_id,'concordancia_dolorosa','auto:reactions_given_infelizmente_concordo_50',jsonb_build_object('given',v_rg_infelizmente_concordo)) then v_owned:=array_append(v_owned,'concordancia_dolorosa'); v_granted:=v_granted+1; end if;
  end if;
  if not ('simpatia_pelo_erro' = any(v_owned)) and v_rg_pane_mas_gostei >= 50 then
    if public.avesso_grant_badge(p_user_id,'simpatia_pelo_erro','auto:reactions_given_pane_mas_gostei_50',jsonb_build_object('given',v_rg_pane_mas_gostei)) then v_owned:=array_append(v_owned,'simpatia_pelo_erro'); v_granted:=v_granted+1; end if;
  end if;
  if not ('gosto_amargo_alheio' = any(v_owned)) and v_rr_infelizmente_gostei >= 50 then
    if public.avesso_grant_badge(p_user_id,'gosto_amargo_alheio','auto:reactions_received_infelizmente_gostei_50',jsonb_build_object('received',v_rr_infelizmente_gostei)) then v_owned:=array_append(v_owned,'gosto_amargo_alheio'); v_granted:=v_granted+1; end if;
  end if;
  if not ('utilidade_publica' = any(v_owned)) and v_rr_isso_prestou >= 50 then
    if public.avesso_grant_badge(p_user_id,'utilidade_publica','auto:reactions_received_isso_prestou_50',jsonb_build_object('received',v_rr_isso_prestou)) then v_owned:=array_append(v_owned,'utilidade_publica'); v_granted:=v_granted+1; end if;
  end if;
  if not ('patrimonio_magnetico' = any(v_owned)) and v_rr_salvaria_disquete >= 50 then
    if public.avesso_grant_badge(p_user_id,'patrimonio_magnetico','auto:reactions_received_salvaria_disquete_50',jsonb_build_object('received',v_rr_salvaria_disquete)) then v_owned:=array_append(v_owned,'patrimonio_magnetico'); v_granted:=v_granted+1; end if;
  end if;
  if not ('homologado_pelo_barulho' = any(v_owned)) and v_rr_modem_aprovou >= 50 then
    if public.avesso_grant_badge(p_user_id,'homologado_pelo_barulho','auto:reactions_received_modem_aprovou_50',jsonb_build_object('received',v_rr_modem_aprovou)) then v_owned:=array_append(v_owned,'homologado_pelo_barulho'); v_granted:=v_granted+1; end if;
  end if;
  if not ('evidencia_biologica' = any(v_owned)) and v_rr_humano_detectado >= 50 then
    if public.avesso_grant_badge(p_user_id,'evidencia_biologica','auto:reactions_received_humano_detectado_50',jsonb_build_object('received',v_rr_humano_detectado)) then v_owned:=array_append(v_owned,'evidencia_biologica'); v_granted:=v_granted+1; end if;
  end if;
  if not ('tortura_textual' = any(v_owned)) and v_rr_li_me_arrependi >= 50 then
    if public.avesso_grant_badge(p_user_id,'tortura_textual','auto:reactions_received_li_me_arrependi_50',jsonb_build_object('received',v_rr_li_me_arrependi)) then v_owned:=array_append(v_owned,'tortura_textual'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cumplice_de_consenso' = any(v_owned)) and v_rr_infelizmente_concordo >= 50 then
    if public.avesso_grant_badge(p_user_id,'cumplice_de_consenso','auto:reactions_received_infelizmente_concordo_50',jsonb_build_object('received',v_rr_infelizmente_concordo)) then v_owned:=array_append(v_owned,'cumplice_de_consenso'); v_granted:=v_granted+1; end if;
  end if;
  if not ('efeito_pane' = any(v_owned)) and v_rr_pane_mas_gostei >= 50 then
    if public.avesso_grant_badge(p_user_id,'efeito_pane','auto:reactions_received_pane_mas_gostei_50',jsonb_build_object('received',v_rr_pane_mas_gostei)) then v_owned:=array_append(v_owned,'efeito_pane'); v_granted:=v_granted+1; end if;
  end if;
  if not ('flash_efemero' = any(v_owned)) and v_stories >= 1 then
    if public.avesso_grant_badge(p_user_id,'flash_efemero','auto:stories_ge_1',jsonb_build_object('stories',v_stories)) then v_owned:=array_append(v_owned,'flash_efemero'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cineasta_do_absurdo' = any(v_owned)) and v_stories >= 30 then
    if public.avesso_grant_badge(p_user_id,'cineasta_do_absurdo','auto:stories_ge_30',jsonb_build_object('stories',v_stories)) then v_owned:=array_append(v_owned,'cineasta_do_absurdo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('cronica_do_dia' = any(v_owned)) and v_stories_24h then
    if public.avesso_grant_badge(p_user_id,'cronica_do_dia','auto:stories_5_in_24h',jsonb_build_object('window','24h')) then v_owned:=array_append(v_owned,'cronica_do_dia'); v_granted:=v_granted+1; end if;
  end if;
  if not ('espectador_assiduo' = any(v_owned)) and v_story_eng >= 100 then
    if public.avesso_grant_badge(p_user_id,'espectador_assiduo','auto:story_engagement_100',jsonb_build_object('engagement',v_story_eng)) then v_owned:=array_append(v_owned,'espectador_assiduo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('album_de_familia_estranha' = any(v_owned)) and v_photos >= 1 then
    if public.avesso_grant_badge(p_user_id,'album_de_familia_estranha','auto:photos_ge_1',jsonb_build_object('photos',v_photos)) then v_owned:=array_append(v_owned,'album_de_familia_estranha'); v_granted:=v_granted+1; end if;
  end if;
  if not ('galeria_de_evidencias' = any(v_owned)) and v_photos >= 20 then
    if public.avesso_grant_badge(p_user_id,'galeria_de_evidencias','auto:photos_ge_20',jsonb_build_object('photos',v_photos)) then v_owned:=array_append(v_owned,'galeria_de_evidencias'); v_granted:=v_granted+1; end if;
  end if;
  if not ('curador_de_recados' = any(v_owned)) and v_guest_received >= 15 then
    if public.avesso_grant_badge(p_user_id,'curador_de_recados','auto:guestbook_received_ge_15',jsonb_build_object('received',v_guest_received)) then v_owned:=array_append(v_owned,'curador_de_recados'); v_granted:=v_granted+1; end if;
  end if;
  if not ('visitante_de_canto' = any(v_owned)) and v_guest_given >= 30 then
    if public.avesso_grant_badge(p_user_id,'visitante_de_canto','auto:guestbook_given_ge_30',jsonb_build_object('given',v_guest_given)) then v_owned:=array_append(v_owned,'visitante_de_canto'); v_granted:=v_granted+1; end if;
  end if;
  if not ('testemunha_ocular' = any(v_owned)) and v_mode_days_observer >= 30 then
    if public.avesso_grant_badge(p_user_id,'testemunha_ocular','auto:mode_days_observer_30',jsonb_build_object('days',v_mode_days_observer)) then v_owned:=array_append(v_owned,'testemunha_ocular'); v_granted:=v_granted+1; end if;
  end if;
  if not ('agente_do_cotidiano' = any(v_owned)) and v_mode_days_world >= 30 then
    if public.avesso_grant_badge(p_user_id,'agente_do_cotidiano','auto:mode_days_world_30',jsonb_build_object('days',v_mode_days_world)) then v_owned:=array_append(v_owned,'agente_do_cotidiano'); v_granted:=v_granted+1; end if;
  end if;
  if not ('entusiasta_da_desordem' = any(v_owned)) and v_mode_days_chaos >= 30 then
    if public.avesso_grant_badge(p_user_id,'entusiasta_da_desordem','auto:mode_days_chaos_30',jsonb_build_object('days',v_mode_days_chaos)) then v_owned:=array_append(v_owned,'entusiasta_da_desordem'); v_granted:=v_granted+1; end if;
  end if;
  if not ('turista_de_realidades' = any(v_owned)) and v_mode_changes >= 5 then
    if public.avesso_grant_badge(p_user_id,'turista_de_realidades','auto:mode_changes_5',jsonb_build_object('changes',v_mode_changes)) then v_owned:=array_append(v_owned,'turista_de_realidades'); v_granted:=v_granted+1; end if;
  end if;
  if not ('espectador_profissional' = any(v_owned)) and v_observer_seconds >= 360000 and v_observer_posts = 0 then
    if public.avesso_grant_badge(p_user_id,'espectador_profissional','auto:observer_100h_no_posts',jsonb_build_object('qualified_seconds',v_observer_seconds,'observer_posts',v_observer_posts)) then v_owned:=array_append(v_owned,'espectador_profissional'); v_granted:=v_granted+1; end if;
  end if;
  if not ('nativo_do_mundo' = any(v_owned)) and v_posts_world >= 100 then
    if public.avesso_grant_badge(p_user_id,'nativo_do_mundo','auto:posts_in_world_100',jsonb_build_object('posts',v_posts_world)) then v_owned:=array_append(v_owned,'nativo_do_mundo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('general_do_caos' = any(v_owned)) and v_posts_chaos >= 100 then
    if public.avesso_grant_badge(p_user_id,'general_do_caos','auto:posts_in_chaos_100',jsonb_build_object('posts',v_posts_chaos)) then v_owned:=array_append(v_owned,'general_do_caos'); v_granted:=v_granted+1; end if;
  end if;
  if not ('trimestre_de_sobrevivencia' = any(v_owned)) and v_age_days >= 90 then
    if public.avesso_grant_badge(p_user_id,'trimestre_de_sobrevivencia','auto:age_90d',jsonb_build_object('age_days',v_age_days)) then v_owned:=array_append(v_owned,'trimestre_de_sobrevivencia'); v_granted:=v_granted+1; end if;
  end if;
  if not ('veterano_de_meia_tigela' = any(v_owned)) and v_age_days >= 180 then
    if public.avesso_grant_badge(p_user_id,'veterano_de_meia_tigela','auto:age_180d',jsonb_build_object('age_days',v_age_days)) then v_owned:=array_append(v_owned,'veterano_de_meia_tigela'); v_granted:=v_granted+1; end if;
  end if;
  if not ('primeiro_ciclo' = any(v_owned)) and v_age_days >= 365 then
    if public.avesso_grant_badge(p_user_id,'primeiro_ciclo','auto:age_365d',jsonb_build_object('age_days',v_age_days)) then v_owned:=array_append(v_owned,'primeiro_ciclo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('duas_voltas' = any(v_owned)) and v_age_days >= 730 then
    if public.avesso_grant_badge(p_user_id,'duas_voltas','auto:age_730d',jsonb_build_object('age_days',v_age_days)) then v_owned:=array_append(v_owned,'duas_voltas'); v_granted:=v_granted+1; end if;
  end if;
  if not ('aniversariante_do_fluxo' = any(v_owned)) and v_anniversary_activity then
    if public.avesso_grant_badge(p_user_id,'aniversariante_do_fluxo','auto:network_anniversary_activity',jsonb_build_object('month',v_anniv_month,'day',v_anniv_day)) then v_owned:=array_append(v_owned,'aniversariante_do_fluxo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('vigilante_do_fim_do_ano' = any(v_owned)) and v_newyear then
    if public.avesso_grant_badge(p_user_id,'vigilante_do_fim_do_ano','auto:new_year_post',jsonb_build_object('window','23:30-00:30')) then v_owned:=array_append(v_owned,'vigilante_do_fim_do_ano'); v_granted:=v_granted+1; end if;
  end if;
  if not ('madrugador_de_domingo' = any(v_owned)) and v_sunday_morning then
    if public.avesso_grant_badge(p_user_id,'madrugador_de_domingo','auto:sunday_morning_activity',jsonb_build_object('window','06:00-08:00')) then v_owned:=array_append(v_owned,'madrugador_de_domingo'); v_granted:=v_granted+1; end if;
  end if;
  if not ('detector_de_feriado' = any(v_owned)) and v_holidays_max >= 3 then
    if public.avesso_grant_badge(p_user_id,'detector_de_feriado','auto:holidays_3_same_year',jsonb_build_object('holidays_in_year',v_holidays_max)) then v_owned:=array_append(v_owned,'detector_de_feriado'); v_granted:=v_granted+1; end if;
  end if;
  -- #95 abalo_sismico: DESABILITADO — não há log de instabilidade/latência.
  if not ('mare_de_reacoes' = any(v_owned)) and v_post_all_8 then
    if public.avesso_grant_badge(p_user_id,'mare_de_reacoes','auto:post_all_8_reactions',jsonb_build_object('reactions',8)) then v_owned:=array_append(v_owned,'mare_de_reacoes'); v_granted:=v_granted+1; end if;
  end if;
  if not ('voz_ecoante' = any(v_owned)) and v_post_30_responders then
    if public.avesso_grant_badge(p_user_id,'voz_ecoante','auto:post_distinct_responders_30',jsonb_build_object('responders',30)) then v_owned:=array_append(v_owned,'voz_ecoante'); v_granted:=v_granted+1; end if;
  end if;
  if not ('equilibrio_instavel' = any(v_owned)) and v_post_balanced then
    if public.avesso_grant_badge(p_user_id,'equilibrio_instavel','auto:post_balanced_reactions_15',jsonb_build_object('each',15)) then v_owned:=array_append(v_owned,'equilibrio_instavel'); v_granted:=v_granted+1; end if;
  end if;
  if not ('madrugada_em_claro' = any(v_owned)) and v_night_streak >= 4 then
    if public.avesso_grant_badge(p_user_id,'madrugada_em_claro','auto:night_presence_4_nights',jsonb_build_object('nights',v_night_streak)) then v_owned:=array_append(v_owned,'madrugada_em_claro'); v_granted:=v_granted+1; end if;
  end if;

  -- #100 POR ÚLTIMO: conta os emblemas já possuídos (inclui os concedidos
  -- nesta mesma execução) — "50 OUTROS emblemas".
  select id into v_cidadao_id from public.badges where slug = 'cidadao_do_avesso';
  if v_cidadao_id is not null and not ('cidadao_do_avesso' = any(v_owned)) then
    select count(*) into v_badges_others from public.user_badges ub
    where ub.user_id = p_user_id and ub.badge_id <> v_cidadao_id;
    if v_badges_others >= 50 then
      if public.avesso_grant_badge(p_user_id,'cidadao_do_avesso','auto:badges_ge_50_others',jsonb_build_object('others',v_badges_others)) then v_owned:=array_append(v_owned,'cidadao_do_avesso'); v_granted:=v_granted+1; end if;
    end if;
  end if;

  return v_granted;
end;
$$;
revoke all on function public.avesso_evaluate_badges(uuid) from public, anon, authenticated;
comment on function public.avesso_evaluate_badges(uuid) is
  'AVESSO emblemas: avalia as regras do catálogo de 100 contra os dados do usuário e concede o que foi ganho. Idempotente. Só triggers/servidor; #100 por último. #17 e #95 desabilitadas; #47 só no trigger de plaza.';

-- ---------------------------------------------------------------------------
-- 8. Triggers de evento
--    O avaliador nunca bloqueia a ação do usuário: erro vira WARNING e o
--    INSERT/UPDATE original segue. Avaliação de presença (sessões) só roda
--    ao cruzar um bloco de 30 min ou mudar o dia, para não avaliar tudo a
--    cada heartbeat (~60s).
-- ---------------------------------------------------------------------------
create or replace function private.trg_avesso_badges_evaluate()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_other uuid;
begin
  if tg_table_name = 'posts' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
  elsif tg_table_name = 'responses' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
    select p.author_id into v_other from public.posts p where p.id = new.post_id;
    if v_other is not null and v_other <> new.author_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'post_reactions' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    select p.author_id into v_other from public.posts p where p.id = new.post_id;
    if v_other is not null and v_other <> new.user_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'plaza_messages' and tg_op = 'INSERT' then
    if new.user_id is not null then
      perform public.avesso_evaluate_badges(new.user_id);
      -- #47 assembleia_geral: pico de simultaneidade no momento da mensagem.
      if public.avesso_concurrent_users(new.created_at) > 100 then
        perform public.avesso_grant_badge(
          new.user_id, 'assembleia_geral', 'auto:plaza_peak_100',
          jsonb_build_object(
            'concurrent_users', public.avesso_concurrent_users(new.created_at),
            'at', new.created_at));
      end if;
    end if;
  elsif tg_table_name = 'direct_messages' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.sender_id);
    if new.recipient_id is not null and new.recipient_id <> new.sender_id then
      perform public.avesso_evaluate_badges(new.recipient_id);
    end if;
  elsif tg_table_name = 'friendships' and (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    if new.status = 'accepted' then
      perform public.avesso_evaluate_badges(new.requester_id);
      perform public.avesso_evaluate_badges(new.addressee_id);
    end if;
  elsif tg_table_name = 'stories' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
  elsif tg_table_name = 'story_reactions' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    select s.author_id into v_other from public.stories s where s.id = new.story_id;
    if v_other is not null and v_other <> new.user_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'story_comments' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    select s.author_id into v_other from public.stories s where s.id = new.story_id;
    if v_other is not null and v_other <> new.user_id then
      perform public.avesso_evaluate_badges(v_other);
    end if;
  elsif tg_table_name = 'guestbook_entries' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.author_id);
    if new.profile_id is not null and new.profile_id <> new.author_id then
      perform public.avesso_evaluate_badges(new.profile_id);
    end if;
  elsif tg_table_name = 'profile_photos' and tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
  elsif tg_table_name = 'profiles' and (tg_op = 'INSERT' or tg_op = 'UPDATE') then
    perform public.avesso_evaluate_badges(new.id);
  end if;
  return new;
exception when others then
  raise warning 'avesso badges: trigger % em % falhou: %', tg_op, tg_table_name, sqlerrm;
  return new;
end;
$$;
revoke all on function private.trg_avesso_badges_evaluate() from public, anon, authenticated;

create or replace function private.trg_avesso_badges_on_mode_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  -- Log primeiro (o avaliador lê o log na mesma transação).
  if tg_op = 'INSERT' then
    insert into public.avesso_mode_history (user_id, mode, changed_at, source)
    values (new.user_id, new.participation_mode, now(), 'trigger');
  elsif tg_op = 'UPDATE' and old.participation_mode is distinct from new.participation_mode then
    insert into public.avesso_mode_history (user_id, mode, changed_at, source)
    values (new.user_id, new.participation_mode, now(), 'trigger');
  end if;
  perform public.avesso_evaluate_badges(new.user_id);
  return new;
exception when others then
  raise warning 'avesso badges: modo/histórico falhou para %: %', new.user_id, sqlerrm;
  return new;
end;
$$;
revoke all on function private.trg_avesso_badges_on_mode_change() from public, anon, authenticated;

create or replace function private.trg_avesso_badges_on_session()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.avesso_evaluate_badges(new.user_id);
    return new;
  end if;
  if floor(new.qualified_seconds::numeric / 1800) > floor(coalesce(old.qualified_seconds, 0)::numeric / 1800)
     or (new.last_heartbeat_at at time zone 'UTC')::date <> (old.last_heartbeat_at at time zone 'UTC')::date then
    perform public.avesso_evaluate_badges(new.user_id);
  end if;
  return new;
exception when others then
  raise warning 'avesso badges: avaliação de sessão falhou para %: %', new.user_id, sqlerrm;
  return new;
end;
$$;
revoke all on function private.trg_avesso_badges_on_session() from public, anon, authenticated;

drop trigger if exists avesso_badges_evaluate_posts on public.posts;
create trigger avesso_badges_evaluate_posts
after insert on public.posts
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_responses on public.responses;
create trigger avesso_badges_evaluate_responses
after insert on public.responses
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_post_reactions on public.post_reactions;
create trigger avesso_badges_evaluate_post_reactions
after insert on public.post_reactions
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_plaza on public.plaza_messages;
create trigger avesso_badges_evaluate_plaza
after insert on public.plaza_messages
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_dms on public.direct_messages;
create trigger avesso_badges_evaluate_dms
after insert on public.direct_messages
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_friendships on public.friendships;
create trigger avesso_badges_evaluate_friendships
after insert or update on public.friendships
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_stories on public.stories;
create trigger avesso_badges_evaluate_stories
after insert on public.stories
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_story_reactions on public.story_reactions;
create trigger avesso_badges_evaluate_story_reactions
after insert on public.story_reactions
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_story_comments on public.story_comments;
create trigger avesso_badges_evaluate_story_comments
after insert on public.story_comments
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_guestbook on public.guestbook_entries;
create trigger avesso_badges_evaluate_guestbook
after insert on public.guestbook_entries
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_photos on public.profile_photos;
create trigger avesso_badges_evaluate_photos
after insert on public.profile_photos
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_evaluate_profiles on public.profiles;
create trigger avesso_badges_evaluate_profiles
after insert or update on public.profiles
for each row execute function private.trg_avesso_badges_evaluate();

drop trigger if exists avesso_badges_on_mode_change on public.user_world_preferences;
create trigger avesso_badges_on_mode_change
after insert or update on public.user_world_preferences
for each row execute function private.trg_avesso_badges_on_mode_change();

drop trigger if exists avesso_badges_on_session on public.avesso_activity_sessions;
create trigger avesso_badges_on_session
after insert or update of qualified_seconds on public.avesso_activity_sessions
for each row execute function private.trg_avesso_badges_on_session();

-- Backfill do log de modos: uma linha por usuário com o modo atual.
-- Idempotente (não duplica se rodar de novo). Trocas anteriores a esta
-- migration não estão no log — só o modo atual é semeado.
insert into public.avesso_mode_history (user_id, mode, changed_at, source)
select w.user_id, w.participation_mode, coalesce(w.updated_at, now()), 'backfill'
from public.user_world_preferences w
where not exists (
  select 1 from public.avesso_mode_history h where h.user_id = w.user_id
);

-- ---------------------------------------------------------------------------
-- 9. Backfill: concede os emblemas já ganhos (contagens no RAISE NOTICE)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  v_users bigint := 0;
  v_grants bigint := 0;
  v_g integer;
  v_before bigint;
  v_after bigint;
begin
  select count(*) into v_before from public.user_badges;
  for r in select id from public.profiles order by created_at loop
    v_users := v_users + 1;
    begin
      v_g := public.avesso_evaluate_badges(r.id);
      v_grants := v_grants + v_g;
    exception when others then
      raise warning 'avesso badges: backfill falhou para %: %', r.id, sqlerrm;
    end;
  end loop;
  -- #47 histórico: mensagem na Praça enviada com >100 simultâneos.
  for r in
    select distinct pm.user_id as id
    from public.plaza_messages pm
    where pm.user_id is not null and pm.character_id is null
      and public.avesso_concurrent_users(pm.created_at) > 100
  loop
    begin
      if public.avesso_grant_badge(r.id, 'assembleia_geral', 'auto:plaza_peak_100',
          jsonb_build_object('backfill', true)) then
        v_grants := v_grants + 1;
      end if;
    exception when others then
      raise warning 'avesso badges: backfill #47 falhou para %: %', r.id, sqlerrm;
    end;
  end loop;
  select count(*) into v_after from public.user_badges;
  raise notice 'avesso badges backfill: % usuários avaliados, % concessões novas, user_badges % -> %',
    v_users, v_grants, v_before, v_after;
end $$;
