-- backup projesinin her gece gönderdiği sonuç. problems boşsa yedek sorunsuz alınmıştır.
create table backups (
  id bigint generated always as identity primary key,
  sources jsonb not null,
  copies jsonb not null,
  problems jsonb not null,
  created_at timestamptz not null default now()
);
create index backups_time on backups (created_at desc);

-- Sorun sürerken nedeni değişirse yeniden haber verilir; süre yine started_at'ten hesaplanır.
alter table incidents add column reason_at timestamptz not null default now();
