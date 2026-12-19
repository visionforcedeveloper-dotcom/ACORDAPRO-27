-- ============================================================
-- AcordaPro — Supabase Analytics Setup
-- Execute este arquivo no SQL Editor do Supabase
-- ============================================================

-- ── 1. Sessões por dispositivo ────────────────────────────────
-- Upsert a cada abertura do app. Contém info do device e versão.

create table if not exists app_sessions (
  device_id     text primary key,
  platform      text,                        -- 'ios' | 'android'
  app_version   text,                        -- ex: '3.8.0'
  build_number  text,                        -- ex: '175'
  device_name   text,                        -- ex: 'ios / Apple / iPhone'
  os_version    text,                        -- ex: '17.4'
  locale        text,                        -- ex: 'pt-BR'
  timezone      text,                        -- ex: 'America/Sao_Paulo'
  session_count int      default 1,          -- quantas vezes abriu o app
  is_pro        boolean  default false,       -- assinante ativo?
  first_seen    timestamptz default now(),
  last_seen     timestamptz default now()
);

alter table app_sessions enable row level security;
drop policy if exists "anon all" on app_sessions;
create policy "anon all" on app_sessions for all using (true) with check (true);


-- ── 2. Eventos individuais ────────────────────────────────────
-- Um registro por evento: app_open, alarm_created, mission_completed, etc.

create table if not exists app_events (
  id          uuid primary key default gen_random_uuid(),
  device_id   text,
  event_type  text not null,
  metadata    jsonb    default '{}',
  app_version text,
  platform    text,
  created_at  timestamptz default now()
);

alter table app_events enable row level security;
drop policy if exists "anon insert" on app_events;
create policy "anon insert" on app_events for insert with check (true);

create index if not exists idx_app_events_type    on app_events(event_type, created_at desc);
create index if not exists idx_app_events_device  on app_events(device_id,  created_at desc);
create index if not exists idx_app_events_date    on app_events(created_at desc);


-- ── 3. Log de alarmes ─────────────────────────────────────────
-- Cada ação num alarme: criado, disparado, soneca, desligado.

create table if not exists alarm_logs (
  id             uuid primary key default gen_random_uuid(),
  device_id      text,
  alarm_id       text,
  action         text,         -- 'created'|'updated'|'deleted'|'triggered'|'snoozed'|'dismissed'
  hour           int,
  minute         int,
  mission_type   text,
  sound_id       text,
  repeat_days    jsonb,        -- array de dias da semana [0-6]
  snooze_enabled boolean,
  app_version    text,
  platform       text,
  created_at     timestamptz default now()
);

alter table alarm_logs enable row level security;
drop policy if exists "anon insert" on alarm_logs;
create policy "anon insert" on alarm_logs for insert with check (true);

create index if not exists idx_alarm_logs_action  on alarm_logs(action,    created_at desc);
create index if not exists idx_alarm_logs_device  on alarm_logs(device_id, created_at desc);
create index if not exists idx_alarm_logs_mission on alarm_logs(mission_type);


-- ── 4. Log de missões ─────────────────────────────────────────
-- Detalhes de cada missão: tipo, duração, tentativas, sucesso.

create table if not exists mission_logs (
  id           uuid primary key default gen_random_uuid(),
  device_id    text,
  alarm_id     text,
  mission_type text,
  duration_sec int     default 0,    -- segundos para completar
  attempts     int     default 1,
  success      boolean default true,
  app_version  text,
  platform     text,
  created_at   timestamptz default now()
);

alter table mission_logs enable row level security;
drop policy if exists "anon insert" on mission_logs;
create policy "anon insert" on mission_logs for insert with check (true);

create index if not exists idx_mission_logs_type    on mission_logs(mission_type, created_at desc);
create index if not exists idx_mission_logs_success on mission_logs(success,      created_at desc);
create index if not exists idx_mission_logs_device  on mission_logs(device_id,    created_at desc);


-- ── 5. Log de erros ───────────────────────────────────────────
-- Erros silenciosos do app para debugging e monitoramento.

create table if not exists error_logs (
  id          uuid primary key default gen_random_uuid(),
  device_id   text,
  error_code  text,
  error_msg   text,
  context     jsonb    default '{}',
  app_version text,
  platform    text,
  created_at  timestamptz default now()
);

alter table error_logs enable row level security;
drop policy if exists "anon insert" on error_logs;
create policy "anon insert" on error_logs for insert with check (true);

create index if not exists idx_error_logs_code on error_logs(error_code, created_at desc);


-- ── 6. Log de onboarding ──────────────────────────────────────
-- Funil do onboarding: quais passos cada usuário completou.

create table if not exists onboarding_logs (
  id          uuid primary key default gen_random_uuid(),
  device_id   text,
  step        text,            -- 'intro1'|'quiz1'|'perm_ios'|'completed'|...
  completed   boolean default false,
  app_version text,
  platform    text,
  created_at  timestamptz default now()
);

alter table onboarding_logs enable row level security;
drop policy if exists "anon insert" on onboarding_logs;
create policy "anon insert" on onboarding_logs for insert with check (true);

create index if not exists idx_onboarding_step   on onboarding_logs(step,      created_at desc);
create index if not exists idx_onboarding_device on onboarding_logs(device_id, created_at desc);


-- ── 7. Config de versões mínimas (já existia) ─────────────────
-- Mantém a tabela existente, apenas garante que existe.

create table if not exists app_config (
  key   text primary key,
  value text not null
);

alter table app_config enable row level security;
drop policy if exists "allow anon select" on app_config;
create policy "allow anon select" on app_config for select using (true);

-- Valores padrão (ajuste conforme necessário)
insert into app_config (key, value) values
  ('min_version_android', '3.8.0'),
  ('min_version_ios',     '3.8.0'),
  ('store_url_android',   'https://play.google.com/store/apps/details?id=com.acordapro.app'),
  ('store_url_ios',       'https://apps.apple.com/app/id6803535936')
on conflict (key) do nothing;


-- ============================================================
-- VIEWS úteis para monitoramento
-- ============================================================

-- DAU: usuários ativos por dia
create or replace view dau as
select
  date_trunc('day', created_at) as day,
  count(distinct device_id)     as active_users,
  platform
from app_events
where event_type = 'app_open'
group by 1, 3
order by 1 desc;

-- Missões mais populares
create or replace view popular_missions as
select
  mission_type,
  count(*)                                      as total,
  count(*) filter (where success = true)        as completed,
  count(*) filter (where success = false)       as failed,
  round(avg(duration_sec))                      as avg_duration_sec,
  round(100.0 * count(*) filter (where success = true) / count(*), 1) as success_rate_pct
from mission_logs
group by mission_type
order by total desc;

-- Versões em uso
create or replace view app_versions as
select
  app_version,
  platform,
  count(distinct device_id) as devices,
  max(last_seen)            as last_seen
from app_sessions
group by app_version, platform
order by last_seen desc;

-- Retenção: sessões por dispositivo
create or replace view user_retention as
select
  session_count,
  count(*) as users
from app_sessions
group by session_count
order by session_count;

-- Erros mais frequentes
create or replace view top_errors as
select
  error_code,
  count(*)            as occurrences,
  count(distinct device_id) as affected_devices,
  max(created_at)     as last_seen,
  min(created_at)     as first_seen
from error_logs
group by error_code
order by occurrences desc;


-- ============================================================
-- VIEWS EXTRAS — análises mais detalhadas
-- ============================================================

-- Horários de alarme mais usados (para entender hábitos dos usuários)
create or replace view popular_alarm_times as
select
  hour,
  minute,
  count(*) as total_alarms,
  count(distinct device_id) as unique_users
from alarm_logs
where action = 'created'
group by hour, minute
order by total_alarms desc
limit 20;

-- Faixas de horário de despertar
create or replace view wake_time_distribution as
select
  case
    when hour between 4  and 5  then '04h-06h (madrugada)'
    when hour between 6  and 7  then '06h-08h (cedo)'
    when hour between 8  and 9  then '08h-10h (manhã)'
    when hour between 10 and 11 then '10h-12h (manhã tarde)'
    when hour between 12 and 17 then '12h-18h (tarde)'
    else '18h+ (noite/tarde)'
  end as faixa,
  count(*) as alarmes
from alarm_logs
where action = 'created'
group by 1
order by alarmes desc;

-- Taxa de completude de missões por tipo
create or replace view mission_completion_rate as
select
  ml.mission_type,
  count(*)                                            as total_tentativas,
  count(*) filter (where ml.success = true)           as completadas,
  round(100.0 * count(*) filter (where ml.success = true) / nullif(count(*), 0), 1) as taxa_pct,
  round(avg(ml.duration_sec) filter (where ml.success = true)) as tempo_medio_seg
from mission_logs ml
group by ml.mission_type
order by total_tentativas desc;

-- Qual missão mais causa soneca (usuário desligou sem completar)
create or replace view snooze_by_mission as
select
  al_trigger.mission_type,
  count(*) filter (where al_snooze.id is not null) as snoozed,
  count(*)                                          as triggered,
  round(100.0 * count(*) filter (where al_snooze.id is not null) / nullif(count(*), 0), 1) as snooze_rate_pct
from alarm_logs al_trigger
left join alarm_logs al_snooze
  on al_snooze.alarm_id = al_trigger.alarm_id
  and al_snooze.action = 'snoozed'
  and al_snooze.created_at > al_trigger.created_at
  and al_snooze.created_at < al_trigger.created_at + interval '5 minutes'
where al_trigger.action = 'triggered'
group by al_trigger.mission_type
order by snooze_rate_pct desc;

-- Usuários novos por dia
create or replace view new_users_per_day as
select
  date_trunc('day', first_seen) as day,
  count(*)                       as new_users,
  platform
from app_sessions
group by 1, 3
order by 1 desc;

-- MAU: usuários ativos nos últimos 30 dias
create or replace view mau as
select
  count(distinct device_id) as monthly_active_users,
  platform
from app_events
where event_type = 'app_open'
  and created_at >= now() - interval '30 days'
group by platform;

-- Versões do app em campo com % de usuários
create or replace view version_adoption as
select
  app_version,
  platform,
  count(distinct device_id)                                   as devices,
  round(100.0 * count(distinct device_id) /
    sum(count(distinct device_id)) over (partition by platform), 1) as pct_platform
from app_sessions
group by app_version, platform
order by platform, devices desc;

-- Funil do onboarding: onde os usuários abandonam
create or replace view onboarding_funnel as
select
  step,
  count(distinct device_id) as users_reached,
  platform
from onboarding_logs
group by step, platform
order by users_reached desc;

-- Dispositivos com mais erros (para identificar problemas específicos de hardware/OS)
create or replace view error_prone_devices as
select
  s.device_name,
  s.os_version,
  s.platform,
  count(e.id) as error_count,
  array_agg(distinct e.error_code) as error_codes
from error_logs e
join app_sessions s on s.device_id = e.device_id
group by s.device_name, s.os_version, s.platform
having count(e.id) > 1
order by error_count desc
limit 20;

-- Resumo geral do app (dashboard principal)
create or replace view app_dashboard as
select
  (select count(distinct device_id) from app_sessions)                           as total_users,
  (select count(distinct device_id) from app_events
   where event_type = 'app_open' and created_at >= now() - interval '1 day')     as dau,
  (select count(distinct device_id) from app_events
   where event_type = 'app_open' and created_at >= now() - interval '7 days')    as wau,
  (select count(distinct device_id) from app_events
   where event_type = 'app_open' and created_at >= now() - interval '30 days')   as mau,
  (select count(*) from alarm_logs where action = 'created')                      as total_alarms_created,
  (select count(*) from mission_logs where success = true)                        as total_missions_completed,
  (select count(distinct device_id) from app_sessions where is_pro = true)        as pro_users,
  (select count(*) from error_logs where created_at >= now() - interval '7 days') as errors_last_7d;
