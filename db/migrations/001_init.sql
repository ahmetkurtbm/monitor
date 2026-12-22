-- Son kontrolün başlama anı; tek satırdır. İki kontrolün aynı anda çalışmasını engeller.
create table last_run (started_at timestamptz not null);
insert into last_run values ('-infinity');

-- Her kontrolün sonucu
create table checks (
  id bigint generated always as identity primary key,
  project text not null,
  ok boolean not null,
  latency_ms integer not null,
  error text,
  checked_at timestamptz not null default now()
);
create index checks_project_time on checks (project, checked_at desc);
create index checks_time on checks (checked_at);

-- Bir projenin çalışmadığı aralık
create table incidents (
  id bigint generated always as identity primary key,
  project text not null,
  reason text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  down_mail_at timestamptz,
  up_mail_at timestamptz
);
-- Bir projenin aynı anda tek açık olayı olur.
create unique index incidents_open on incidents (project) where ended_at is null;
create index incidents_time on incidents (started_at desc);
